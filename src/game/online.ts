// Online play: talks to the server (server/) and remembers this device's
// online games.
//
// No account is needed: whoever starts a game gets a secret key for their
// seat and an invite link for a friend, who gets a key of their own on
// accepting it. The keys stay in this browser.

import { isIos, isStandalone } from "./device";
import type { Move, Seat } from "./engine/engine";

export type Clock = "realtime" | "async";

export const CLOCKS: Record<Clock, { name: string; text: string }> = {
  realtime: { name: "In one sitting", text: "Each turn has 10 minutes. Whoever runs out of time loses." },
  async: { name: "Over days", text: "Each turn has 24 hours. Whoever runs out of time loses." },
};

export type Status = "waiting" | "playing" | "over";

/** One line of the chat, which is for the whole table. */
export interface ChatMessage {
  id: number;
  seat: Seat;
  text: string;
  at: number;
}

/** The server's view of a game for one player (see server/src/match.ts). */
export interface MatchView {
  id: string;
  seat: Seat;
  clock: Clock;
  status: Status;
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
  result: null | { by: "game" | "resign" | "timeout"; winners: Seat[]; seat?: Seat; at: number };
  /** This player passes until someone plays a card or a region is decided. */
  standing: boolean;
  chat: ChatMessage[];
  /** A rematch was asked for: where to join it, and whether this player asked. */
  rematch: null | { id: string; invite: string; mine: boolean };
  /** This seat gets notifications on some device. */
  push: boolean;
  version: number;
}

/** What an invite is for (see invitePreview there). */
export interface InvitePreview {
  clock: Clock;
  names: (string | null)[];
  taken: boolean[];
  seat: Seat;
}

/** A game in the waiting room (see server/src/waitingRoom.ts). */
export interface OpenGame {
  id: string;
  invite: string;
  names: string[];
  clock: Clock;
  players: number;
  taken: number;
  createdAt: number;
}

/** One online game this device takes part in, with its last known state for the list of games. */
export interface OnlineEntry {
  id: string;
  token: string;
  seat: Seat;
  clock: Clock;
  /** Join key of the invite link, while seats are free. */
  invite?: string | null;
  /** Id of the latest chat line of someone else, and of the last one read on this device. */
  chat?: number;
  chatSeen?: number;
  /** Someone else asks for a rematch. */
  rematch?: boolean;
  createdAt: number;
  status?: Status;
  names?: (string | null)[];
  myTurn?: boolean;
  won?: boolean | null;
  deadline?: number | null;
  updatedAt?: number;
  /** The server no longer has this game. */
  gone?: boolean;
}

/** Server address, set when the site is built (VITE_ONLINE_SERVER). Without it there is no online play. */
export const server = () => ((import.meta.env?.VITE_ONLINE_SERVER as string | undefined) ?? "").replace(/\/+$/, "");
export const onlineAvailable = () => server() !== "";

export const nameOf = (names: (string | null)[] | undefined, seat: Seat) => names?.[seat] || `Player ${seat + 1}`;

// ------------------------------------------------------------------ storage

export const LIST_KEY = "emperor:online";
const NAME_KEY = "emperor:name";

const read = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* no storage: the games last until the page closes */
  }
};

/** The name this device plays under online. */
export const playerName = (): string => {
  const name = read<unknown>(NAME_KEY, "");
  return typeof name === "string" ? name : "";
};
export const storePlayerName = (name: string) => write(NAME_KEY, name.trim().slice(0, 16));

/** Games that wait for this player first, then the latest. */
const sorted = (list: OnlineEntry[]) => {
  const rank = (e: OnlineEntry) => (e.gone || e.status === "over" ? 3 : e.myTurn ? 0 : e.status === "playing" ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
};

export function listGames(): OnlineEntry[] {
  const list = read<OnlineEntry[]>(LIST_KEY, []);
  return Array.isArray(list) ? sorted(list.filter((e) => e && typeof e.id === "string" && typeof e.token === "string")) : [];
}

export const findGame = (id: string): OnlineEntry | null => listGames().find((e) => e.id === id) ?? null;

function keep(entry: OnlineEntry): OnlineEntry {
  write(LIST_KEY, [entry, ...listGames().filter((e) => e.id !== entry.id)]);
  return entry;
}

export function forgetGame(id: string) {
  write(LIST_KEY, listGames().filter((e) => e.id !== id));
}

/** The latest chat line of someone else. */
export const lastChat = (view: MatchView) => [...view.chat].reverse().find((c) => c.seat !== view.seat)?.id ?? 0;
export const unread = (e: OnlineEntry) => (e.chat ?? 0) > (e.chatSeen ?? 0);
/** What this device has read is kept apart from what the server tells. */
const findSeen = (id: string) => ({ chatSeen: findGame(id)?.chatSeen });

/** The chat was read on this device up to this line. */
export function markChatSeen(id: string, line: number) {
  const entry = findGame(id);
  if (entry && (entry.chatSeen ?? 0) < line) keep({ ...entry, chatSeen: line });
}

/** Keep what a view tells for the list of games. */
export function noteView(entry: OnlineEntry, view: MatchView): OnlineEntry {
  const myTurn = view.status === "playing" && view.turn === view.seat;
  const left = !!view.left[view.seat];
  return keep({
    ...entry,
    ...findSeen(entry.id),
    invite: view.invite,
    chat: lastChat(view),
    rematch: !!view.rematch && !view.rematch.mine,
    status: left ? "over" : view.status,
    names: view.names,
    myTurn: myTurn && !left,
    won: left ? false : view.result ? view.result.winners.includes(view.seat) : null,
    deadline: view.deadline,
    updatedAt: Date.now(),
    gone: false,
  });
}

// ------------------------------------------------------------------ requests

export class OnlineError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function api<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const SERVER = server();
  if (!SERVER) throw new OnlineError("Online play is not set up for this site.");
  let res: Response;
  try {
    res = await fetch(`${SERVER}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: { ...(options.body === undefined ? {} : { "Content-Type": "application/json" }), ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new OnlineError("The server cannot be reached. Check your connection and try again.");
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new OnlineError(data?.error ?? "The server gave no answer that can be read.", res.status);
  return data;
}

interface Made {
  id: string;
  token: string;
  seat: Seat;
  view: MatchView;
}
const madeEntry = (made: Made) => noteView({ id: made.id, token: made.token, seat: made.seat, clock: made.view.clock, createdAt: Date.now() }, made.view);

/** Start a game: with a link for friends, or in the waiting room for anyone. */
export async function createGame(o: { clock: Clock; players: number; open: boolean; name: string }): Promise<OnlineEntry> {
  const entry = madeEntry(await api<Made>("/games", { body: o }));
  void reusePush(entry);
  return entry;
}

/** The games in the waiting room. */
export const openGames = async () => (await api<{ games: OpenGame[] }>("/waiting")).games;

export const previewInvite = (id: string, invite: string) => api<InvitePreview>(`/games/${encodeURIComponent(id)}/invite/${encodeURIComponent(invite)}`);

export async function joinGame(id: string, invite: string, name: string): Promise<{ entry: OnlineEntry; view: MatchView }> {
  const joined = await api<{ token: string; seat: Seat; view: MatchView }>(`/games/${encodeURIComponent(id)}/join`, { body: { invite, name } });
  const entry = noteView({ id, token: joined.token, seat: joined.seat, clock: joined.view.clock, createdAt: Date.now() }, joined.view);
  void reusePush(entry);
  return { entry, view: joined.view };
}

const post = (entry: OnlineEntry, path: string, body: unknown = {}) => api<MatchView>(`/games/${entry.id}/${path}`, { token: entry.token, body });

export const fetchView = (entry: OnlineEntry) => api<MatchView>(`/games/${entry.id}`, { token: entry.token });
export const sendMove = (entry: OnlineEntry, move: Move) => post(entry, "move", { move });
export const sendStanding = (entry: OnlineEntry, on: boolean) => post(entry, "standing", { on });
export const sendResign = (entry: OnlineEntry) => post(entry, "resign");
export const sendChat = (entry: OnlineEntry, text: string) => post(entry, "chat", { text });

/** Ask for a rematch, or join the one someone else asked for. Gives the new game. */
export async function rematch(entry: OnlineEntry): Promise<OnlineEntry> {
  const made = await api<Made | { join: { id: string; invite: string } }>(`/games/${entry.id}/rematch`, { token: entry.token, body: {} });
  if (!("join" in made)) {
    const next = madeEntry(made);
    void reusePush(next);
    return next;
  }
  return findGame(made.join.id) ?? (await joinGame(made.join.id, made.join.invite, playerName())).entry;
}

/** A link that moves this seat to another device: whoever opens it first plays the seat from then on. */
export async function handoverLink(entry: OnlineEntry): Promise<string> {
  const { key } = await api<{ key: string }>(`/games/${entry.id}/handover`, { token: entry.token, body: {} });
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("seat", `${entry.id}.${key}`);
  return url.href;
}

/** Take a seat over on this device. Asked once for each key, however often the screen asks. */
const taking = new Map<string, Promise<OnlineEntry>>();
export function takeSeat(id: string, key: string): Promise<OnlineEntry> {
  const k = `${id}.${key}`;
  if (!taking.has(k))
    taking.set(
      k,
      api<{ token: string; seat: Seat; view: MatchView }>(`/games/${encodeURIComponent(id)}/take`, { body: { key } }).then((taken) => {
        const entry = noteView({ id, token: taken.token, seat: taken.seat, clock: taken.view.clock, createdAt: Date.now() }, taken.view);
        void reusePush(entry);
        return entry;
      }),
    );
  // Kept only while it is on its way: a later tap on the same link asks the server again.
  const asked = taking.get(k)!;
  void asked.catch(() => undefined).then(() => taking.delete(k));
  return asked;
}

/** Call off an invite nobody has accepted. */
export async function withdrawGame(entry: OnlineEntry): Promise<void> {
  await api<void>(`/games/${entry.id}/withdraw`, { token: entry.token, body: {} });
  forgetGame(entry.id);
}

interface Summary {
  chat?: number;
  rematch?: boolean;
  id: string;
  status?: Status | number;
  error?: string;
  names?: (string | null)[];
  myTurn?: boolean;
  deadline?: number | null;
  won?: boolean | null;
  updatedAt?: number;
}

/** Ask the server how every game of this device stands. Offline: the list as it was. */
export async function refreshGames(): Promise<OnlineEntry[]> {
  const list = listGames();
  const open = list.filter((e) => !e.gone);
  if (!server() || !open.length) return list;
  let games: Summary[];
  try {
    ({ games } = await api<{ games: Summary[] }>("/games/status", { body: { games: open.map((e) => ({ id: e.id, token: e.token })) } }));
  } catch {
    return list;
  }
  const fresh = list.map((e) => {
    const s = games.find((g) => g.id === e.id);
    if (!s) return e;
    if (s.error) return s.status === 404 || s.status === 403 ? { ...e, gone: true, myTurn: false } : e;
    return { ...e, status: s.status as Status, names: s.names, myTurn: s.myTurn, deadline: s.deadline, won: s.won, chat: s.chat, rematch: s.rematch, updatedAt: s.updatedAt };
  });
  write(LIST_KEY, fresh);
  return sorted(fresh);
}

// ------------------------------------------------------------------ live

/** How long to wait before connecting again, longer each time it fails. */
export const retryAfter = (failures: number) => Math.min(30_000, 1000 * 2 ** Math.min(failures, 5));
const PING_EVERY = 25_000;

/**
 * Follow a game: `onView` gets the view now and after every change,
 * `onState` whether there is a connection, `onGone` when the server no longer
 * has the game. Connects again by itself. Returns how to stop.
 */
export function watchGame(entry: OnlineEntry, on: { view: (v: MatchView) => void; state: (connected: boolean) => void; gone: (message: string) => void }): () => void {
  let stopped = false;
  let ws: WebSocket | null = null;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;

  const again = () => {
    if (stopped) return;
    on.state(false);
    clearTimeout(timer);
    timer = setTimeout(connect, retryAfter(failures++));
  };
  const connect = () => {
    if (stopped) return;
    try {
      ws = new WebSocket(`${server().replace(/^http/, "ws")}/games/${entry.id}/ws?token=${encodeURIComponent(entry.token)}`);
    } catch {
      return again();
    }
    const mine = ws;
    mine.onopen = () => {
      failures = 0;
      on.state(true);
      clearInterval(ping);
      ping = setInterval(() => mine.readyState === WebSocket.OPEN && mine.send(JSON.stringify({ type: "ping" })), PING_EVERY);
      mine.send(JSON.stringify({ type: "visible", visible: document.visibilityState === "visible" }));
    };
    mine.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data)) as { type?: string; view?: MatchView };
        if (msg.type === "view" && msg.view) on.view(msg.view);
      } catch {
        /* not ours */
      }
    };
    mine.onclose = () => {
      if (ws !== mine || stopped) return;
      clearInterval(ping);
      // The connection may have been refused because the game is gone: ask once in the plain way.
      fetchView(entry).then(on.view, (err: unknown) => {
        if (err instanceof OnlineError && (err.status === 404 || err.status === 403)) {
          stopped = true;
          on.gone(err.message);
        }
      });
      again();
    };
  };
  // A phone lets a connection in the background go: look again when the app is back on screen.
  const shown = () => {
    // The server sends no notification to a player who has the game on screen.
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "visible", visible: document.visibilityState === "visible" }));
    if (document.visibilityState !== "visible" || stopped) return;
    if (!ws || ws.readyState > WebSocket.OPEN) {
      failures = 0;
      clearTimeout(timer);
      connect();
    }
  };
  document.addEventListener("visibilitychange", shown);
  window.addEventListener("online", shown);
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(ping);
    document.removeEventListener("visibilitychange", shown);
    window.removeEventListener("online", shown);
    ws?.close();
  };
}

// ------------------------------------------------------------------ invites

/** The link a friend opens to join: the address of the game with `join=<id>.<key>`. */
export function inviteLink(id: string, invite: string): string {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("join", `${id}.${invite}`);
  return url.href;
}

const GAME_ID = /^[A-Za-z0-9_-]{6,32}$/;
/** An id and a key in the address, as `<name>=<id>.<key>`. Ids and keys have no dot in them. */
const pairIn = (search: string, name: string): [string, string] | null => {
  const [id, key, more] = (new URLSearchParams(search).get(name) ?? "").split(".");
  return id && key && more === undefined && GAME_ID.test(id) && /^[A-Za-z0-9_-]+$/.test(key) ? [id, key] : null;
};

/** The invite in the address this page was opened with, if any. */
export function inviteInAddress(search: string): { id: string; invite: string } | null {
  const pair = pairIn(search, "join");
  return pair && { id: pair[0], invite: pair[1] };
}

/** A seat to take over on this device (see handoverLink). */
export function seatInAddress(search: string): { id: string; key: string } | null {
  const pair = pairIn(search, "seat");
  return pair && { id: pair[0], key: pair[1] };
}

/** The game a notification was about. */
export function gameInAddress(search: string): string | null {
  const id = new URLSearchParams(search).get("game") ?? "";
  return GAME_ID.test(id) ? id : null;
}

/** Take an invite, a seat or a game out of the address, so that it is not kept or shared again. */
export function tidyInvite() {
  const q = new URLSearchParams(location.search);
  if (!["join", "seat", "game"].some((name) => q.has(name))) return;
  for (const name of ["join", "seat", "game"]) q.delete(name);
  history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
}

// ------------------------------------------------------------------ notifications

const PUSH_KEY = "emperor:push";

/**
 * Can this device be told when it is the player's turn? "install": an iPhone
 * does so only for the game on its Home Screen. "denied": the player said no
 * to the browser, and only the browser's settings can change that.
 */
export type PushState = "unsupported" | "install" | "denied" | "off" | "on";

export function pushState(): PushState {
  if (!onlineAvailable() || typeof navigator === "undefined") return "unsupported";
  if (isIos() && !isStandalone()) return "install";
  if (!("serviceWorker" in navigator) || typeof PushManager === "undefined" || typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && read<unknown>(PUSH_KEY, null) === "on" ? "on" : "off";
}

const worker = () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(() => navigator.serviceWorker.ready);

const keyBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** This device's subscription, made when there is none yet. */
async function subscription(make: boolean): Promise<PushSubscription | null> {
  const registration = await worker();
  const have = await registration.pushManager.getSubscription();
  if (have || !make) return have;
  const { publicKey } = await api<{ publicKey: string | null }>("/vapid");
  if (!publicKey) throw new OnlineError("Notifications are not set up on the server yet.");
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

const live = () => listGames().filter((e) => !e.gone && e.status !== "over");

/** Turn notifications on for this device: every game of it tells this device from now on. */
export async function enablePush(): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") throw new OnlineError("The browser does not allow notifications for this site.");
  const sub = await subscription(true);
  write(PUSH_KEY, "on");
  await Promise.all(live().map((e) => post(e, "push", { subscription: sub }).catch(() => undefined)));
}

export async function disablePush(): Promise<void> {
  write(PUSH_KEY, "off");
  const sub = await subscription(false).catch(() => null);
  if (!sub) return;
  await Promise.all(live().map((e) => post(e, "unpush", { endpoint: sub.endpoint }).catch(() => undefined)));
  await sub.unsubscribe().catch(() => undefined);
}

/**
 * Send this device a notification now. Gives the answer of the phone's or browser's own
 * notification service: 201 is taken, 0 is a server without keys, anything else says it was refused.
 */
export async function testPush(): Promise<number> {
  const sub = await subscription(false);
  if (!sub) throw new OnlineError("This device is not known for notifications any more: turn them off and on again.");
  return (await api<{ status: number }>("/push-test", { body: { subscription: sub } })).status;
}

/** A new game on a device with notifications on gets them too. */
async function reusePush(entry: OnlineEntry): Promise<void> {
  try {
    if (pushState() !== "on") return;
    const sub = await subscription(false);
    if (sub) await post(entry, "push", { subscription: sub });
  } catch {
    /* the game goes on without notifications */
  }
}

/** Time left on a clock, in the largest unit that says enough. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 2 * 3600) return `${Math.floor(s / 3600)} h`;
  if (s >= 3600) return `1 h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
