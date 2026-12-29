// One online game, as pure functions over plain JSON.
//
// The Durable Object in worker.ts stores a Match and calls these functions;
// keeping them free of Cloudflare lets the rules of online play (invites,
// clocks, passing on, the chat) be tested with vitest like the engine itself.
//
// A match has a list of seats, each with its own secret key and name. There
// are no accounts. Like a game on a device, a match is its start and its
// moves: the position is worked out again from those, here and in the app.

import { GameState, Move, Seat, applyMove, newGame } from "../../src/game/engine/engine";

export type Clock = "realtime" | "async";

/** Realtime: 10 minutes for each turn. Async: 24 hours. */
export const CLOCK_MS: Record<Clock, number> = {
  realtime: 10 * 60 * 1000,
  async: 24 * 60 * 60 * 1000,
};

/** Async play warns a player once when this much of their time is left. */
export const WARN_BEFORE = 60 * 60 * 1000;

/** An invite nobody accepts is thrown away after a week; a finished game after 30 days. */
export const INVITE_TTL = 7 * 24 * 60 * 60 * 1000;
export const FINISHED_TTL = 30 * 24 * 60 * 60 * 1000;

export const PLAYERS = [2, 3, 4];
export const NAME_MAX = 16;

/** A chat line is at most this long; a match keeps its last CHAT_KEEP lines. */
export const CHAT_MAX = 300;
export const CHAT_KEEP = 200;
/** At most CHAT_BURST lines in CHAT_WINDOW per seat, against floods. */
export const CHAT_BURST = 5;
export const CHAT_WINDOW = 10_000;

/** A seat keeps at most this many devices to send notifications to. */
export const PUSH_MAX = 5;

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** One line of the chat, which is for the whole table: teammates may not confer. */
export interface ChatMessage {
  /** Counts up from 1 within a match: tells an app which lines it has seen. */
  id: number;
  seat: Seat;
  text: string;
  at: number;
}

export interface SeatInfo {
  /** Whoever holds it plays this seat. null until someone takes the seat. */
  token: string | null;
  /** The name the player gave: just how the others see them. */
  name: string | null;
  /** This player passes until someone plays a card or a region is decided. */
  standing: boolean;
  /** In a game for three or four: this player gave up or ran out of time, and the seat passes from then on. */
  left?: "resign" | "timeout";
  /** A key that moves this seat to another device, once. */
  move?: string | null;
  /** Where to send this player's notifications. */
  push?: PushSub[];
  /** The "one hour left" notice for the current turn has been sent. */
  warned?: boolean;
}

export interface Match {
  v: 1;
  id: string;
  clock: Clock;
  createdAt: number;
  seats: SeatInfo[];
  /** Join key of the invite link: it gives the next free seat, until all are taken. */
  invite: string | null;
  /** The game is in the waiting room, for anyone, until its seats are taken. */
  open?: boolean;
  seed: number;
  moves: Move[];
  startedAt: number | null;
  /** When the time of the player on turn runs out. */
  deadline: number | null;
  /** How the game ended, once it has. `seat`: who resigned or ran out of time. */
  result: null | { by: "game" | "resign" | "timeout"; winners: Seat[]; seat?: Seat; at: number };
  chat?: ChatMessage[];
  /** After the game: a player asked for a rematch, in a new game the others can join. */
  rematch?: { id: string; invite: string; by: Seat };
  /** Goes up with every change, so the app can tell an old view from a new one. */
  version: number;
  updatedAt: number;
}

export type Status = "waiting" | "playing" | "over";

/** What a player gets: the game is open to all at the table, so little of it is their own. */
export interface MatchView {
  id: string;
  seat: Seat;
  clock: Clock;
  status: Status;
  /** A name for each seat; null for a seat nobody has taken, or a player without a name. */
  names: (string | null)[];
  /** Which seats are taken. */
  taken: boolean[];
  /** Per seat: gave up or ran out of time in a game that goes on. */
  left: ("resign" | "timeout" | null)[];
  /** While seats are free: the key of the invite link, and whether the game is in the waiting room. */
  invite: string | null;
  open: boolean;
  seed: number;
  moves: Move[];
  /** Whose turn it is. */
  turn: Seat;
  deadline: number | null;
  result: Match["result"];
  standing: boolean;
  chat: ChatMessage[];
  /** A rematch was asked for: where to join it, and whether this player asked. */
  rematch: null | { id: string; invite: string; mine: boolean };
  /** This seat gets notifications on some device. */
  push: boolean;
  version: number;
}

/** A short state of one game, for a player's list of games. */
export interface MatchSummary {
  id: string;
  seat: Seat;
  clock: Clock;
  status: Status;
  names: (string | null)[];
  myTurn: boolean;
  deadline: number | null;
  won: boolean | null;
  /** Id of the latest chat line of someone else (0: none), to show unread ones. */
  chat: number;
  /** Someone else asks for a rematch. */
  rematch: boolean;
  updatedAt: number;
}

export class MatchError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export const cleanName = (name: unknown): string | null => (typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || null : null);
export const nameOf = (m: Match, seat: Seat) => m.seats[seat].name ?? `Player ${seat + 1}`;

export const statusOf = (m: Match): Status => (m.result ? "over" : m.startedAt ? "playing" : "waiting");

/** The position of the game, from its start and its moves. */
export function stateOf(m: Match): GameState {
  let s = newGame(m.seats.length, m.seed);
  for (const move of m.moves) s = applyMove(s, move);
  return s;
}

/** A match read back from storage. A later version that stores more brings an older match up to date here. */
export function upgradeMatch(m: Match): Match {
  return m;
}

export interface CreateOptions {
  id: string;
  clock: Clock;
  /** How many play (missing: two). */
  players?: number;
  /** The seat the host takes. Seat 0 plays first. */
  hostSeat: Seat;
  hostToken: string;
  hostName?: unknown;
  invite: string;
  /** Anyone may join, from the waiting room (missing: only whoever gets the link). */
  open?: boolean;
  seed: number;
  now: number;
}

export function createMatch(o: CreateOptions): Match {
  const players = o.players ?? 2;
  if (!(o.clock in CLOCK_MS)) throw new MatchError("Unknown clock.");
  if (!PLAYERS.includes(players)) throw new MatchError("The game is for 2, 3 or 4 players.");
  if (!Number.isInteger(o.hostSeat) || o.hostSeat < 0 || o.hostSeat >= players) throw new MatchError("Unknown seat.");
  return {
    v: 1,
    id: o.id,
    clock: o.clock,
    createdAt: o.now,
    seats: Array.from({ length: players }, (_, i) => (i === o.hostSeat ? { token: o.hostToken, name: cleanName(o.hostName), standing: false } : { token: null, name: null, standing: false })),
    invite: o.invite,
    ...(o.open === true ? { open: true } : {}),
    seed: o.seed,
    moves: [],
    startedAt: null,
    deadline: null,
    result: null,
    version: 1,
    updatedAt: o.now,
  };
}

const touch = (m: Match, now: number) => {
  m.version++;
  m.updatedAt = now;
};

const freeSeat = (m: Match, key: string): Seat => {
  const seat = key && m.invite === key ? m.seats.findIndex((s) => !s.token) : -1;
  if (seat < 0) throw new MatchError("This invite has been used, or was withdrawn.", 404);
  return seat;
};

/** What an invite is for, before it is accepted. */
export function invitePreview(m: Match, key: string): { clock: Clock; names: (string | null)[]; taken: boolean[]; seat: Seat } {
  const seat = freeSeat(m, key);
  return { clock: m.clock, names: m.seats.map((s) => s.name), taken: m.seats.map((s) => !!s.token), seat };
}

/** Take the next free seat. The game starts when every seat is taken. */
export function joinMatch(m: Match, key: string, token: string, name: unknown, now: number): Seat {
  const seat = freeSeat(m, key);
  m.seats[seat] = { token, name: cleanName(name), standing: false };
  if (m.seats.every((s) => s.token)) {
    m.invite = null;
    m.open = undefined;
    m.startedAt = now;
    m.deadline = now + CLOCK_MS[m.clock];
  }
  touch(m, now);
  return seat;
}

/** The seat a secret key belongs to. */
export function seatOf(m: Match, token: string | null | undefined): Seat {
  const seat = token ? m.seats.findIndex((s) => s.token === token) : -1;
  if (seat < 0) throw new MatchError("This game is not yours on this device.", 403);
  return seat;
}

const playing = (m: Match) => {
  if (statusOf(m) === "waiting") throw new MatchError("The game has not started: not every seat is taken yet.", 409);
  if (m.result) throw new MatchError("The game is over.", 409);
};

const here = (m: Match, seat: Seat) => {
  if (m.seats[seat].left) throw new MatchError("You have left this game.", 409);
};

/**
 * Pass for everyone who need not be asked: a player who chose to pass on, one
 * without cards, and one who left. Passing on stops when a region is decided.
 * Ends the match when the game is over.
 */
function settle(m: Match, state: GameState, now: number): void {
  let s = state;
  while (!s.result && (m.seats[s.turn].standing || m.seats[s.turn].left || !s.players[s.turn].hand.length)) {
    const pass: Move = { t: "pass", seat: s.turn };
    s = applyMove(s, pass);
    m.moves.push(pass);
    if (s.events.some((e) => e.t === "struggle")) for (const seat of m.seats) seat.standing = false;
  }
  for (const seat of m.seats) seat.warned = undefined;
  if (s.result) {
    m.result = { by: "game", winners: s.result.winners, at: now };
    m.deadline = null;
    for (const seat of m.seats) seat.standing = false;
  } else m.deadline = now + CLOCK_MS[m.clock];
}

/** A player's turn: a card with all it does, or a pass. */
export function play(m: Match, seat: Seat, move: Move, now: number): void {
  playing(m);
  here(m, seat);
  if (!move || move.seat !== seat) throw new MatchError("It is not your turn.", 409);
  let next: GameState;
  try {
    next = applyMove(stateOf(m), move);
  } catch (e) {
    throw new MatchError(e instanceof Error ? e.message : "That move is not allowed.", 409);
  }
  m.moves.push(move);
  // A card ends the passing on of the others; a decided region that of everyone.
  const decided = next.events.some((e) => e.t === "struggle");
  m.seats.forEach((s, i) => {
    if (decided || (move.t === "play" && i !== seat)) s.standing = false;
  });
  settle(m, next, now);
  touch(m, now);
}

/** Settle, and let the clock of whoever is on turn run on when nothing was passed. */
function keepClock(m: Match, now: number) {
  const before = m.moves.length;
  const { deadline } = m;
  const warned = m.seats.map((s) => s.warned);
  settle(m, stateOf(m), now);
  if (m.moves.length === before && !m.result) {
    m.deadline = deadline;
    m.seats.forEach((s, i) => (s.warned = warned[i]));
  }
}

/** Pass until someone plays a card or a region is decided, or stop doing so. */
export function setStanding(m: Match, seat: Seat, on: boolean, now: number): void {
  playing(m);
  here(m, seat);
  m.seats[seat].standing = on;
  keepClock(m, now);
  touch(m, now);
}

const others = (m: Match, seat: Seat): Seat[] => m.seats.map((_, i) => i).filter((i) => i !== seat);

/**
 * A player gives up or runs out of time. With two, the other wins. With three
 * or four the game goes on for the rest, and the seat passes from then on;
 * when only one is left, that one wins.
 */
function leave(m: Match, seat: Seat, by: "resign" | "timeout", now: number): void {
  const staying = others(m, seat).filter((i) => !m.seats[i].left);
  if (staying.length < 2) {
    m.result = { by, winners: staying, seat, at: now };
    m.deadline = null;
  } else {
    m.seats[seat].left = by;
    m.seats[seat].standing = false;
    keepClock(m, now);
  }
  touch(m, now);
}

export function resign(m: Match, seat: Seat, now: number): void {
  playing(m);
  here(m, seat);
  leave(m, seat, "resign", now);
}

/** Acts when the time of the player on turn has run out. Returns the seat it ran out for, or null. */
export function timeouts(m: Match, now: number): Seat | null {
  if (statusOf(m) !== "playing" || m.deadline === null || now < m.deadline) return null;
  const seat = stateOf(m).turn;
  leave(m, seat, "timeout", now);
  return seat;
}

const warns = (m: Match) => CLOCK_MS[m.clock] > 2 * WARN_BEFORE;

/** The seat to warn now that an hour is left on its clock (once for each turn), or null. Marks it warned. */
export function dueWarning(m: Match, now: number): Seat | null {
  if (statusOf(m) !== "playing" || m.deadline === null || !warns(m) || now < m.deadline - WARN_BEFORE) return null;
  const seat = stateOf(m).turn;
  if (m.seats[seat].warned) return null;
  m.seats[seat].warned = true;
  return seat;
}

/** When the match is thrown away. */
const expiry = (m: Match) => (m.result ? m.result.at + FINISHED_TTL : m.startedAt ? null : m.createdAt + INVITE_TTL);
export const expired = (m: Match, now: number) => (expiry(m) ?? Infinity) <= now;

/** When the room next has something to do: a warning, a clock that runs out, or the match is thrown away. */
export function nextAlarm(m: Match): number {
  if (m.deadline === null || m.result) return expiry(m) ?? m.updatedAt + FINISHED_TTL;
  return warns(m) && !m.seats.some((s) => s.warned) ? m.deadline - WARN_BEFORE : m.deadline;
}

// ------------------------------------------------------------------ chat

/** Add a line to the chat. Returns it. */
export function say(m: Match, seat: Seat, text: unknown, now: number): ChatMessage {
  if (statusOf(m) === "waiting") throw new MatchError("The chat opens when the game starts.", 409);
  const clean = typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, CHAT_MAX) : "";
  if (!clean) throw new MatchError("Write something first.");
  const chat = (m.chat ??= []);
  if (chat.filter((c) => c.seat === seat && c.at > now - CHAT_WINDOW).length >= CHAT_BURST) throw new MatchError("That is a lot at once: wait a moment.", 429);
  const line: ChatMessage = { id: (chat.at(-1)?.id ?? 0) + 1, seat, text: clean, at: now };
  chat.push(line);
  if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
  touch(m, now);
  return line;
}

// ------------------------------------------------------------------ rematch

/** What the new game of a rematch is made with: the same table, with the asker as its host. */
export function rematchOptions(m: Match, seat: Seat): { clock: Clock; players: number; name: string | null } {
  if (!m.result) throw new MatchError("A rematch can be asked for when the game is over.", 409);
  return { clock: m.clock, players: m.seats.length, name: m.seats[seat].name };
}

// ------------------------------------------------------------------ another device

/** Open this player's seat for another device: whoever uses the key next takes it over. */
export function openSeat(m: Match, seat: Seat, key: string, now: number): void {
  m.seats[seat].move = key;
  touch(m, now);
}

/** Take a seat over with its key: the device that had it no longer plays it. */
export function takeSeat(m: Match, key: string, token: string, now: number): Seat {
  const seat = key ? m.seats.findIndex((s) => s.move === key) : -1;
  if (seat < 0) throw new MatchError("This link has been used, or is no longer valid.", 404);
  m.seats[seat].token = token;
  m.seats[seat].move = null;
  // The notifications of the old device go with it.
  m.seats[seat].push = [];
  touch(m, now);
  return seat;
}

// ------------------------------------------------------------------ notifications

/** The services that deliver notifications for the browsers: a test is sent to these and nowhere else. */
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

/** A subscription this server may send a test to: well formed, and at a browser's own notification service. */
export function testable(s: unknown): PushSub {
  if (!validSub(s)) throw new MatchError("That is no subscription for notifications.");
  let host = "";
  try {
    host = new URL(s.endpoint).hostname;
  } catch {
    /* no address */
  }
  if (!PUSH_HOSTS.test(host)) throw new MatchError("That is no subscription for notifications.");
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

const validSub = (s: unknown): s is PushSub => {
  const sub = s as PushSub | null;
  return !!sub && typeof sub.endpoint === "string" && /^https:\/\//.test(sub.endpoint) && sub.endpoint.length < 1000 && typeof sub.keys?.p256dh === "string" && typeof sub.keys?.auth === "string";
};

export function addPush(m: Match, seat: Seat, sub: unknown): void {
  if (!validSub(sub)) throw new MatchError("That is no subscription for notifications.");
  const list = (m.seats[seat].push ?? []).filter((p) => p.endpoint !== sub.endpoint);
  list.push({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  m.seats[seat].push = list.slice(-PUSH_MAX);
}

export function dropPush(m: Match, endpoint: unknown): void {
  for (const s of m.seats) if (s.push) s.push = s.push.filter((p) => p.endpoint !== endpoint);
}

export interface Notice {
  title: string;
  body: string;
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const rivals = (m: Match, seat: Seat) => list(others(m, seat).map((i) => nameOf(m, i)));

/**
 * What to tell a player after a change they did not make: that it is their
 * turn, or that the game is over. Null when the change asks nothing of them.
 * `before`: how the game stood, and whose turn it was.
 */
export function notice(m: Match, seat: Seat, before: { status: Status; turn: Seat | null }): Notice | null {
  const status = statusOf(m);
  if (m.seats[seat].left) return null;
  if (status === "over" && before.status !== "over") {
    const r = m.result!;
    const how = r.by === "resign" ? `${nameOf(m, r.seat!)} resigned. ` : r.by === "timeout" ? `${nameOf(m, r.seat!)} ran out of time. ` : "";
    const won = r.winners.includes(seat);
    const who = list(r.winners.filter((w) => w !== seat).map((w) => nameOf(m, w)));
    const end = won ? (who ? `You and ${who} win.` : "You win.") : who ? `${who} ${r.winners.length > 1 ? "win" : "wins"}.` : "";
    return { title: "The game is over", body: `${how}${end}`.trim() };
  }
  if (status !== "playing") return null;
  if (stateOf(m).turn !== seat) return null;
  if (before.status === "waiting") return { title: "The game begins", body: `Every seat is taken. You play first, against ${rivals(m, seat)}.` };
  if (before.turn === seat) return null;
  return { title: "Your turn", body: `Against ${rivals(m, seat)}. You have ${m.clock === "async" ? "24 hours" : "10 minutes"}.` };
}

export const warningNotice = (m: Match, seat: Seat): Notice => ({ title: "One hour left", body: `It is your turn against ${rivals(m, seat)}. After that you lose on time.` });
export const chatNotice = (m: Match, line: ChatMessage): Notice => ({ title: nameOf(m, line.seat), body: line.text });
export const rematchNotice = (m: Match, by: Seat): Notice => ({ title: "Another game?", body: `${nameOf(m, by)} asks for a rematch.` });

// ------------------------------------------------------------------ views

export function viewOf(m: Match, seat: Seat): MatchView {
  return {
    id: m.id,
    seat,
    clock: m.clock,
    status: statusOf(m),
    names: m.seats.map((s) => s.name),
    taken: m.seats.map((s) => !!s.token),
    left: m.seats.map((s) => s.left ?? null),
    invite: m.invite,
    open: !!m.open,
    seed: m.seed,
    moves: m.moves,
    turn: stateOf(m).turn,
    deadline: m.deadline,
    result: m.result,
    standing: m.seats[seat].standing,
    chat: m.chat ?? [],
    rematch: m.rematch ? { id: m.rematch.id, invite: m.rematch.invite, mine: m.rematch.by === seat } : null,
    push: !!m.seats[seat].push?.length,
    version: m.version,
  };
}

export function summaryOf(m: Match, seat: Seat): MatchSummary {
  const status = statusOf(m);
  const left = !!m.seats[seat].left;
  return {
    id: m.id,
    seat,
    clock: m.clock,
    // For a player who left a game that goes on, it is over.
    status: left ? "over" : status,
    names: m.seats.map((s) => s.name),
    myTurn: !left && status === "playing" && stateOf(m).turn === seat,
    deadline: m.deadline,
    won: left ? false : m.result ? m.result.winners.includes(seat) : null,
    chat: [...(m.chat ?? [])].reverse().find((c) => c.seat !== seat)?.id ?? 0,
    rematch: !!m.rematch && m.rematch.by !== seat,
    updatedAt: m.updatedAt,
  };
}
