// The board of the waiting room: games whose host plays anyone, until their
// seats are taken. Pure functions, like match.ts; the Durable Object in
// worker.ts keeps the list.

import { Clock, INVITE_TTL, Match } from "./match";

/** A game on the board, as every visitor sees it. The invite takes a free seat. */
export interface OpenGame {
  id: string;
  invite: string;
  /** The names of those who are in already (a player without a name is left out). */
  names: string[];
  clock: Clock;
  players: number;
  /** How many seats are taken. */
  taken: number;
  createdAt: number;
}

/** The same, with what only the server knows. */
export interface Posting extends OpenGame {
  /** When someone at the table was last there (0: all gone from the screen). */
  seen: number;
  /** A hash that tells hosts apart, for the limit; never sent to anyone. */
  sender: string;
}

/** One player holds at most this many places on the board, and the board shows at most BOARD_MAX games. */
export const OPEN_PER_SENDER = 5;
export const BOARD_MAX = 100;
/** A player counts as there for this long after their app last said so. */
export const ONLINE_FOR = 70_000;

export const postingOf = (m: Match, sender: string, now: number): Posting => ({
  id: m.id,
  invite: m.invite!,
  names: m.seats.flatMap((s) => (s.token && s.name ? [s.name] : [])),
  clock: m.clock,
  players: m.seats.length,
  taken: m.seats.filter((s) => s.token).length,
  createdAt: m.createdAt,
  seen: now,
  sender,
});

export const outdated = (p: Posting, now: number) => now >= p.createdAt + INVITE_TTL;

/**
 * Is the game up for taking? In one sitting the clock starts at once, so
 * someone must be there; over days, the others hear of it when they look.
 */
export const takeable = (p: Posting, now: number) => !outdated(p, now) && (p.clock === "async" || now - p.seen < ONLINE_FOR);

/** The board: the newest game first. */
export function board(all: Posting[], now: number): OpenGame[] {
  return all
    .filter((p) => takeable(p, now))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, BOARD_MAX)
    .map(({ seen: _seen, sender: _sender, ...open }) => open);
}

export const roomFor = (all: Posting[], sender: string, now: number) => all.filter((p) => p.sender === sender && takeable(p, now)).length < OPEN_PER_SENDER;
