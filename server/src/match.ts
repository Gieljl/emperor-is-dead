// One online game, as pure functions over plain JSON.
//
// The Durable Object in worker.ts stores a Match and calls these functions;
// keeping them free of Cloudflare lets the rules of online play (invites,
// clocks, passing on) be tested with vitest like the engine itself.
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

/** An invite nobody accepts is thrown away after a week; a finished game after 30 days. */
export const INVITE_TTL = 7 * 24 * 60 * 60 * 1000;
export const FINISHED_TTL = 30 * 24 * 60 * 60 * 1000;

/** Online games are for two for now: the list of seats is ready for more. */
export const SEATS = 2;
export const NAME_MAX = 16;

export interface SeatInfo {
  /** Whoever holds it plays this seat. null until someone takes the seat. */
  token: string | null;
  /** Join key of this seat's invite link, until it is used. */
  invite: string | null;
  /** The name the player gave: just how the others see them. */
  name: string | null;
  /** This player passes until someone plays a card or a region is decided. */
  standing: boolean;
}

export interface Match {
  v: 1;
  id: string;
  clock: Clock;
  createdAt: number;
  seats: SeatInfo[];
  seed: number;
  moves: Move[];
  startedAt: number | null;
  /** When the time of the player on turn runs out. */
  deadline: number | null;
  /** How the game ended, once it has. `seat`: who resigned or ran out of time. */
  result: null | { by: "game" | "resign" | "timeout"; winners: Seat[]; seat?: Seat; at: number };
  /** Goes up with every change, so the app can tell an old view from a new one. */
  version: number;
  updatedAt: number;
}

export type Status = "waiting" | "playing" | "over";

/** What a player gets: the game is open to all at the table, so only `seat` and `standing` are their own. */
export interface MatchView {
  id: string;
  seat: Seat;
  clock: Clock;
  status: Status;
  names: (string | null)[];
  seed: number;
  moves: Move[];
  /** Whose turn it is. */
  turn: Seat;
  deadline: number | null;
  result: Match["result"];
  standing: boolean;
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
  /** The seat the host takes. Seat 0 plays first. */
  hostSeat: Seat;
  hostToken: string;
  hostName?: unknown;
  /** A join key for each seat; the host's own is not used. */
  invites: string[];
  seed: number;
  now: number;
}

export function createMatch(o: CreateOptions): Match {
  if (!(o.clock in CLOCK_MS)) throw new MatchError("Unknown clock.");
  if (!Number.isInteger(o.hostSeat) || o.hostSeat < 0 || o.hostSeat >= SEATS) throw new MatchError("Unknown seat.");
  return {
    v: 1,
    id: o.id,
    clock: o.clock,
    createdAt: o.now,
    seats: Array.from({ length: SEATS }, (_, i) =>
      i === o.hostSeat ? { token: o.hostToken, invite: null, name: cleanName(o.hostName), standing: false } : { token: null, invite: o.invites[i], name: null, standing: false },
    ),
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

const seatOfInvite = (m: Match, key: string): Seat => {
  const seat = key ? m.seats.findIndex((s) => s.invite === key) : -1;
  if (seat < 0) throw new MatchError("This invite has been used, or was withdrawn.", 404);
  return seat;
};

/** What an invite is for, before it is accepted. */
export function invitePreview(m: Match, key: string): { clock: Clock; names: (string | null)[]; seat: Seat } {
  const seat = seatOfInvite(m, key);
  return { clock: m.clock, names: m.seats.map((s) => s.name), seat };
}

/** Take the seat of an invite. The game starts when every seat is taken. */
export function joinMatch(m: Match, key: string, token: string, name: unknown, now: number): Seat {
  const seat = seatOfInvite(m, key);
  m.seats[seat] = { token, invite: null, name: cleanName(name), standing: false };
  if (m.seats.every((s) => s.token)) {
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
  if (statusOf(m) === "waiting") throw new MatchError("The game has not started: nobody has accepted the invite yet.", 409);
  if (m.result) throw new MatchError("The game is over.", 409);
};

/**
 * Pass for everyone who need not be asked: a player who chose to pass on, and
 * one without cards. Passing on stops when a region is decided. Ends the
 * match when the game is over.
 */
function settle(m: Match, state: GameState, now: number): void {
  let s = state;
  while (!s.result && (m.seats[s.turn].standing || !s.players[s.turn].hand.length)) {
    const pass: Move = { t: "pass", seat: s.turn };
    s = applyMove(s, pass);
    m.moves.push(pass);
    if (s.events.some((e) => e.t === "struggle")) for (const seat of m.seats) seat.standing = false;
  }
  if (s.result) {
    m.result = { by: "game", winners: s.result.winners, at: now };
    m.deadline = null;
    for (const seat of m.seats) seat.standing = false;
  } else m.deadline = now + CLOCK_MS[m.clock];
}

/** A player's turn: a card with all it does, or a pass. */
export function play(m: Match, seat: Seat, move: Move, now: number): void {
  playing(m);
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

/** Pass until someone plays a card or a region is decided, or stop doing so. */
export function setStanding(m: Match, seat: Seat, on: boolean, now: number): void {
  playing(m);
  m.seats[seat].standing = on;
  const before = m.moves.length;
  const deadline = m.deadline;
  settle(m, stateOf(m), now);
  // Nothing was passed: the clock of whoever is on turn runs on.
  if (m.moves.length === before) m.deadline = deadline;
  touch(m, now);
}

const others = (m: Match, seat: Seat): Seat[] => m.seats.map((_, i) => i).filter((i) => i !== seat);

export function resign(m: Match, seat: Seat, now: number): void {
  playing(m);
  m.result = { by: "resign", winners: others(m, seat), seat, at: now };
  m.deadline = null;
  touch(m, now);
}

/** Ends the game when the time of the player on turn has run out. Returns whether it did. */
export function timeouts(m: Match, now: number): boolean {
  if (statusOf(m) !== "playing" || m.deadline === null || now < m.deadline) return false;
  const seat = stateOf(m).turn;
  m.result = { by: "timeout", winners: others(m, seat), seat, at: now };
  m.deadline = null;
  touch(m, now);
  return true;
}

/** When the match is thrown away. */
const expiry = (m: Match) => (m.result ? m.result.at + FINISHED_TTL : m.startedAt ? null : m.createdAt + INVITE_TTL);
export const expired = (m: Match, now: number) => (expiry(m) ?? Infinity) <= now;
/** When the room next has something to do: a clock runs out, or the match is thrown away. */
export const nextAlarm = (m: Match): number => m.deadline ?? expiry(m) ?? m.updatedAt + FINISHED_TTL;

export function viewOf(m: Match, seat: Seat): MatchView {
  return {
    id: m.id,
    seat,
    clock: m.clock,
    status: statusOf(m),
    names: m.seats.map((s) => s.name),
    seed: m.seed,
    moves: m.moves,
    turn: stateOf(m).turn,
    deadline: m.deadline,
    result: m.result,
    standing: m.seats[seat].standing,
    version: m.version,
  };
}

export function summaryOf(m: Match, seat: Seat): MatchSummary {
  const status = statusOf(m);
  return {
    id: m.id,
    seat,
    clock: m.clock,
    status,
    names: m.seats.map((s) => s.name),
    myTurn: status === "playing" && stateOf(m).turn === seat,
    deadline: m.deadline,
    won: m.result ? m.result.winners.includes(seat) : null,
    updatedAt: m.updatedAt,
  };
}
