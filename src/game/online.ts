// Online play: talks to the server (server/) and remembers this device's
// online games.
//
// No account is needed: whoever starts a game gets a secret key for their
// seat and an invite link for a friend, who gets a key of their own on
// accepting it. The keys stay in this browser.

import type { Move, Seat } from "./engine/engine";

export type Clock = "realtime" | "async";

export const CLOCKS: Record<Clock, { name: string; text: string }> = {
  realtime: { name: "In one sitting", text: "Each turn has 10 minutes. Whoever runs out of time loses." },
  async: { name: "Over days", text: "Each turn has 24 hours. Whoever runs out of time loses." },
};

export type Status = "waiting" | "playing" | "over";

/** The server's view of a game for one player (see server/src/match.ts). */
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
  result: null | { by: "game" | "resign" | "timeout"; winners: Seat[]; seat?: Seat; at: number };
  /** This player passes until someone plays a card or a region is decided. */
  standing: boolean;
  version: number;
}

/** What an invite is for (see invitePreview there). */
export interface InvitePreview {
  clock: Clock;
  names: (string | null)[];
  seat: Seat;
}

/** One online game this device takes part in, with its last known state for the list of games. */
export interface OnlineEntry {
  id: string;
  token: string;
  seat: Seat;
  clock: Clock;
  /** Join key, kept by the host to share the invite link again. */
  invite?: string;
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

/** Keep what a view tells for the list of games. */
export function noteView(entry: OnlineEntry, view: MatchView): OnlineEntry {
  const myTurn = view.status === "playing" && view.turn === view.seat;
  return keep({
    ...entry,
    status: view.status,
    names: view.names,
    myTurn,
    won: view.result ? view.result.winners.includes(view.seat) : null,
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

/** Start a game and get the invite for a friend. */
export async function createGame(clock: Clock, name: string): Promise<{ entry: OnlineEntry; view: MatchView }> {
  const made = await api<{ id: string; token: string; seat: Seat; invite: string; view: MatchView }>("/games", { body: { clock, name } });
  const entry = noteView({ id: made.id, token: made.token, seat: made.seat, clock, invite: made.invite, createdAt: Date.now() }, made.view);
  return { entry, view: made.view };
}

export const previewInvite = (id: string, invite: string) => api<InvitePreview>(`/games/${encodeURIComponent(id)}/invite/${encodeURIComponent(invite)}`);

export async function joinGame(id: string, invite: string, name: string): Promise<{ entry: OnlineEntry; view: MatchView }> {
  const joined = await api<{ token: string; seat: Seat; view: MatchView }>(`/games/${encodeURIComponent(id)}/join`, { body: { invite, name } });
  const entry = noteView({ id, token: joined.token, seat: joined.seat, clock: joined.view.clock, createdAt: Date.now() }, joined.view);
  return { entry, view: joined.view };
}

const post = (entry: OnlineEntry, path: string, body: unknown = {}) => api<MatchView>(`/games/${entry.id}/${path}`, { token: entry.token, body });

export const fetchView = (entry: OnlineEntry) => api<MatchView>(`/games/${entry.id}`, { token: entry.token });
export const sendMove = (entry: OnlineEntry, move: Move) => post(entry, "move", { move });
export const sendStanding = (entry: OnlineEntry, on: boolean) => post(entry, "standing", { on });
export const sendResign = (entry: OnlineEntry) => post(entry, "resign");

/** Call off an invite nobody has accepted. */
export async function withdrawGame(entry: OnlineEntry): Promise<void> {
  await api<void>(`/games/${entry.id}/withdraw`, { token: entry.token, body: {} });
  forgetGame(entry.id);
}

interface Summary {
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
    return { ...e, status: s.status as Status, names: s.names, myTurn: s.myTurn, deadline: s.deadline, won: s.won, updatedAt: s.updatedAt };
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
export function inviteLink(entry: OnlineEntry): string {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("join", `${entry.id}.${entry.invite}`);
  return url.href;
}

/** The invite in the address this page was opened with, if any. Ids and keys have no dot in them. */
export function inviteInAddress(search: string): { id: string; invite: string } | null {
  const [id, invite, more] = (new URLSearchParams(search).get("join") ?? "").split(".");
  return id && invite && more === undefined && /^[A-Za-z0-9_-]{6,32}$/.test(id) && /^[A-Za-z0-9_-]+$/.test(invite) ? { id, invite } : null;
}

/** Take the invite out of the address, so that it is not kept or shared again. */
export function tidyInvite() {
  const q = new URLSearchParams(location.search);
  if (!q.has("join")) return;
  q.delete("join");
  history.replaceState(history.state, "", `${location.pathname}${q.size ? `?${q}` : ""}${location.hash}`);
}

/** Time left on a clock, in the largest unit that says enough. */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 2 * 3600) return `${Math.floor(s / 3600)} h`;
  if (s >= 3600) return `1 h ${Math.floor((s % 3600) / 60)} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
