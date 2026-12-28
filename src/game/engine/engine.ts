// The rules of the game as plain functions: no screen, no network, no clock.
//
// A player's whole turn is one Move: a card with everything it does and the
// follower summoned after it, or a pass. effectsOf lists every legal way to
// carry a card out, with "as far as possible" already applied. The screen,
// the server and the computer all choose from that list.
//
// Nothing is random after newGame.

import { COURT_START, CardId, FACTIONS, Faction, HOME, HOME_FOLLOWERS, INVASION_AT, NEIGHBORS, PER_REGION, REGIONS, RegionId, STARTING_HAND, SUPPORT_OF, followersPerFaction } from "./data";
import { makeRng, shuffle } from "./rng";

export type Count = Record<Faction, number>;
export type Seat = number;
export type RegionResult = Faction | "unstable";

export interface Region {
  followers: Count;
  /** Who controls it once its power struggle is resolved; null until then. */
  result: RegionResult | null;
}

export interface Player {
  hand: CardId[];
  /** Played cards, the latest last: only that one lies face up for the others. */
  played: CardId[];
  court: Count;
}

/** What a card does. `count` leaves out factions of which nothing moves. */
export type Effect =
  /** The card has no effect. */
  | { t: "none" }
  /** Followers from the supply into regions. */
  | { t: "place"; put: { region: RegionId; faction: Faction; n: number }[] }
  /** Two region cards change places; one of them gets the negotiation disc. */
  | { t: "negotiate"; swap: [RegionId, RegionId]; disc: RegionId }
  /** `give` goes from region `from` to region `to`, and `take` the other way. */
  | { t: "swap"; from: RegionId; to: RegionId; give: Faction; take: Faction[] };

type SwapEffect = Extract<Effect, { t: "swap" }>;

export interface Summon {
  region: RegionId;
  faction: Faction;
}

export type Move = { t: "pass"; seat: Seat } | { t: "play"; seat: Seat; card: CardId; effect: Effect; summon: Summon | null };

export interface Result {
  by: "invasion" | "coronation";
  /** More than one: a team, or a tie that nothing breaks. */
  winners: Seat[];
  /** The factions, the most powerful first (coronation only). */
  ranking: Faction[] | null;
  /** What decided it. */
  decidedBy: "sets" | "lastPlayed" | "followers" | "secondFaction" | "firstEmpty" | "shared";
}

/** What the latest move brought about, in order, for the screen to show. */
export type GameEvent =
  | { t: "pass"; seat: Seat }
  | { t: "play"; seat: Seat; card: CardId; effect: Effect }
  | { t: "summon"; seat: Seat; region: RegionId; faction: Faction }
  | { t: "struggle"; region: RegionId; followers: Count; result: RegionResult }
  | { t: "end"; result: Result };

export interface GameState {
  version: 1;
  players: Player[];
  regions: Record<RegionId, Region>;
  supply: Count;
  /** The regions in the order of their struggles: spaces 1 to 8. */
  order: RegionId[];
  /** Regions whose card has a negotiation disc. */
  negotiated: RegionId[];
  /** How many struggles are resolved; order[struggle] is the contested region. */
  struggle: number;
  turn: Seat;
  /** Passes in a row. */
  passes: number;
  /** The latest action of anyone. Passes and struggles leave it as it is. */
  lastAction: { seat: Seat; card: CardId; effect: Effect } | null;
  /** Per seat, the number of its latest action in the game (1 is the first of all), or 0. */
  lastPlayed: number[];
  /** Who played all their cards, the first one first. */
  emptied: Seat[];
  seed: number;
  result: Result | null;
  events: GameEvent[];
}

const count = (scottish = 0, welsh = 0, english = 0): Count => ({ scottish, welsh, english });
export const total = (c: Count) => c.scottish + c.welsh + c.english;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function newGame(players: number, seed: number, first: Seat = 0): GameState {
  if (![2, 3, 4].includes(players)) throw new Error("The game is for 2, 3 or 4 players.");
  if (!Number.isInteger(first) || first < 0 || first >= players) throw new Error("Unknown start player.");
  const rng = makeRng(seed);
  const each = followersPerFaction(players);
  const bag = shuffle(FACTIONS.flatMap((f) => Array<Faction>(each - HOME_FOLLOWERS).fill(f)), rng);
  const draw = (into: Count, n: number) => {
    for (let i = 0; i < n; i++) into[bag.pop()!]++;
  };
  const courts = Array.from({ length: players }, () => count());
  for (const c of courts) draw(c, COURT_START);
  const regions = Object.fromEntries(REGIONS.map((r) => [r, { followers: count(), result: null }])) as unknown as Record<RegionId, Region>;
  for (const f of FACTIONS) regions[HOME[f]].followers[f] = HOME_FOLLOWERS;
  for (const r of REGIONS) draw(regions[r].followers, PER_REGION - total(regions[r].followers));
  const supply = count();
  draw(supply, bag.length);
  return {
    version: 1,
    players: courts.map((court) => ({ hand: [...STARTING_HAND], played: [], court })),
    regions,
    supply,
    order: shuffle([...REGIONS], rng),
    negotiated: [],
    struggle: 0,
    turn: first,
    passes: 0,
    lastAction: null,
    lastPlayed: courts.map(() => 0),
    emptied: [],
    seed,
    result: null,
    events: [],
  };
}

/** Regions whose struggle is still to come: only these take followers. */
export const openRegions = (s: GameState): RegionId[] => REGIONS.filter((r) => s.regions[r].result === null);
export const contested = (s: GameState): RegionId | null => s.order[s.struggle] ?? null;
export const controlled = (s: GameState, f: Faction): RegionId[] => REGIONS.filter((r) => s.regions[r].result === f);
export const unstable = (s: GameState): number => REGIONS.filter((r) => s.regions[r].result === "unstable").length;
const present = (c: Count): Faction[] => FACTIONS.filter((f) => c[f] > 0);

/** Open regions that border one the faction controls, or its home region while that has no disc. */
export function supportRegions(s: GameState, f: Faction): RegionId[] {
  const from = controlled(s, f);
  if (s.regions[HOME[f]].result === null) from.push(HOME[f]);
  return openRegions(s).filter((r) => NEIGHBORS[r].some((n) => from.includes(n)));
}

const NONE: Effect[] = [{ t: "none" }];
const orNone = (list: Effect[]) => (list.length ? list : NONE);

/** Would this swap put back what another player's card has just done, with no other action since? */
function undoes(s: GameState, seat: Seat, card: CardId, e: SwapEffect): boolean {
  const last = s.lastAction;
  if (!last || last.seat === seat || last.card !== card || last.effect.t !== "swap") return false;
  // Per region, what the two swaps together change: nothing at all means the second undoes the first.
  // The first must have changed something itself, or it left nothing to undo.
  const first = change(last.effect);
  if (Object.values(first).every((v) => v === 0)) return false;
  const both = { ...first };
  for (const [k, v] of Object.entries(change(e))) both[k] = (both[k] ?? 0) + v;
  return Object.values(both).every((v) => v === 0);
}

function change(e: SwapEffect): Record<string, number> {
  const d: Record<string, number> = {};
  const add = (r: RegionId, f: Faction, n: number) => (d[`${r}:${f}`] = (d[`${r}:${f}`] ?? 0) + n);
  add(e.from, e.give, -1);
  add(e.to, e.give, 1);
  for (const f of e.take) {
    add(e.to, f, -1);
    add(e.from, f, 1);
  }
  return d;
}

/** Every legal way for a player to carry out a card. Never empty: a card that can do nothing has the effect "none". */
export function effectsOf(s: GameState, seat: Seat, card: CardId): Effect[] {
  const open = openRegions(s);
  const support = SUPPORT_OF[card];
  if (support) {
    const n = Math.min(2, s.supply[support]);
    return n ? orNone(supportRegions(s, support).map((region) => ({ t: "place", put: [{ region, faction: support, n }] }))) : NONE;
  }
  switch (card) {
    case "assemble": {
      const factions = present(s.supply);
      if (!factions.length) return NONE;
      let puts: { region: RegionId; faction: Faction; n: number }[][] = [[]];
      for (const faction of factions) puts = puts.flatMap((p) => open.map((region) => [...p, { region, faction, n: 1 }]));
      return orNone(puts.map((put) => ({ t: "place", put })));
    }
    case "negotiate": {
      const free = s.order.slice(s.struggle).filter((r) => !s.negotiated.includes(r));
      return orNone(free.flatMap((a, i) => free.slice(i + 1).flatMap((b) => [a, b].map((disc): Effect => ({ t: "negotiate", swap: [a, b], disc })))));
    }
    case "manoeuvre": {
      const out: Effect[] = [];
      open.forEach((from, i) => {
        for (const to of open.slice(i + 1))
          for (const give of present(s.regions[from].followers))
            for (const take of present(s.regions[to].followers)) {
              const e: SwapEffect = { t: "swap", from, to, give, take: [take] };
              if (!undoes(s, seat, card, e)) out.push(e);
            }
      });
      return orNone(out);
    }
    case "outmanoeuvre": {
      const list = (n: 1 | 2) => {
        const out: Effect[] = [];
        for (const from of open)
          for (const to of NEIGHBORS[from]) {
            if (s.regions[to].result !== null) continue;
            const there = s.regions[to].followers;
            for (const give of present(s.regions[from].followers))
              for (const take of n === 2 ? pairs(there) : present(there).map((f) => [f])) {
                // One for one is the same swap seen from either region: list it once.
                if (n === 1 && REGIONS.indexOf(from) > REGIONS.indexOf(to)) continue;
                const e: SwapEffect = { t: "swap", from, to, give, take };
                if (!undoes(s, seat, card, e)) out.push(e);
              }
          }
        return out;
      };
      const full = list(2);
      return full.length ? full : orNone(list(1));
    }
    default:
      throw new Error(`Unknown card: ${card}`);
  }
}

/** The ways to take two followers out of these, in the order of the factions. */
const pairs = (c: Count): Faction[][] => FACTIONS.flatMap((a, i) => FACTIONS.slice(i).filter((b) => (a === b ? c[a] >= 2 : c[a] && c[b])).map((b) => [a, b]));

function carryOut(s: GameState, e: Effect): void {
  const shift = (from: Count, to: Count, f: Faction, n = 1) => {
    if (from[f] < n) throw new Error("There are not enough followers.");
    from[f] -= n;
    to[f] += n;
  };
  if (e.t === "place") for (const p of e.put) shift(s.supply, s.regions[p.region].followers, p.faction, p.n);
  if (e.t === "swap") {
    const [a, b] = [s.regions[e.from].followers, s.regions[e.to].followers];
    // Both at once: what is taken must be there before `give` arrives.
    for (const f of e.take) shift(b, a, f);
    shift(a, b, e.give);
  }
  if (e.t === "negotiate") {
    const [i, j] = e.swap.map((r) => s.order.indexOf(r));
    [s.order[i], s.order[j]] = [s.order[j], s.order[i]];
    s.negotiated.push(e.disc);
  }
}

/** The board after a card, before the follower is summoned: what the screen shows as a preview. */
export function afterEffect(state: GameState, effect: Effect): GameState {
  const s = copy(state);
  carryOut(s, effect);
  return s;
}

/** The followers that can be summoned on this board. None at all: summoning is skipped. */
export const summonsOf = (s: GameState): Summon[] => REGIONS.flatMap((region) => present(s.regions[region].followers).map((faction) => ({ region, faction })));

// Moves arrive from the network and from saved games, where the order of an object's keys can differ.
const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && same(x[k], y[k]));
};

/** The state after a move. Throws when the move is not allowed; the state given is never changed. */
export function applyMove(state: GameState, move: Move): GameState {
  if (state.result) throw new Error("The game is over.");
  if (!move || move.seat !== state.turn) throw new Error("It is not your turn.");
  const s = copy(state);
  const p = s.players[move.seat];
  s.events = [];
  if (move.t === "pass") {
    s.events.push({ t: "pass", seat: move.seat });
    s.passes++;
    if (s.passes === s.players.length) {
      s.passes = 0;
      resolveStruggle(s);
    }
  } else if (move.t === "play") {
    const at = p.hand.indexOf(move.card);
    if (at < 0) throw new Error("You do not have that card.");
    if (!effectsOf(state, move.seat, move.card).some((e) => same(e, move.effect))) throw new Error("The card cannot be played like that.");
    const effect = copy(move.effect);
    carryOut(s, effect);
    s.events.push({ t: "play", seat: move.seat, card: move.card, effect });
    const summons = summonsOf(s);
    if (summons.length || move.summon) {
      const pick = summons.find((x) => same(x, move.summon));
      if (!pick) throw new Error("Choose a follower on the board to summon.");
      s.regions[pick.region].followers[pick.faction]--;
      p.court[pick.faction]++;
      s.events.push({ t: "summon", seat: move.seat, ...pick });
    }
    p.hand.splice(at, 1);
    p.played.push(move.card);
    if (!p.hand.length) s.emptied.push(move.seat);
    s.lastPlayed[move.seat] = Math.max(...s.lastPlayed) + 1;
    s.lastAction = { seat: move.seat, card: move.card, effect };
    s.passes = 0;
  } else throw new Error("Unknown move.");
  if (!s.result) s.turn = (s.turn + 1) % s.players.length;
  return s;
}

function resolveStruggle(s: GameState): void {
  const id = contested(s)!;
  const region = s.regions[id];
  const followers = region.followers;
  const most = Math.max(...FACTIONS.map((f) => followers[f]));
  const top = FACTIONS.filter((f) => followers[f] === most);
  region.result = most > 0 && top.length === 1 ? top[0] : "unstable";
  s.events.push({ t: "struggle", region: id, followers: { ...followers }, result: region.result });
  for (const f of FACTIONS) s.supply[f] += followers[f];
  region.followers = count();
  s.struggle++;
  if (unstable(s) >= INVASION_AT) s.result = invasion(s);
  else if (s.struggle === s.order.length) s.result = coronation(s);
  if (s.result) s.events.push({ t: "end", result: s.result });
}

/**
 * The factions by power: the most regions, and on a tie the one that won a
 * struggle last. Two factions without any region cannot be told apart, so
 * then neither is on the list.
 */
export function rankFactions(s: GameState): Faction[] {
  const holds = (f: Faction) => controlled(s, f).length;
  const last = (f: Faction) => Math.max(-1, ...controlled(s, f).map((r) => s.order.indexOf(r)));
  const ranked = [...FACTIONS].sort((a, b) => holds(b) - holds(a) || last(b) - last(a));
  return FACTIONS.filter((f) => holds(f) === 0).length > 1 ? ranked.filter((f) => holds(f) > 0) : ranked;
}

/** Complete sets: one follower of each faction. */
export const setsOf = (c: Count): number => Math.min(...FACTIONS.map((f) => c[f]));

/** With four players, those opposite each other are a team: seats 0 and 2 against 1 and 3. */
export const teamsOf = (s: GameState): Seat[][] =>
  s.players.length === 4
    ? [
        [0, 2],
        [1, 3],
      ]
    : s.players.map((_, i) => [i]);

const best = <T>(list: T[], score: (x: T) => number): T[] => {
  const top = Math.max(...list.map(score));
  return list.filter((x) => score(x) === top);
};

function invasion(s: GameState): Result {
  const court = (team: Seat[]) => Object.fromEntries(FACTIONS.map((f) => [f, team.reduce((n, seat) => n + s.players[seat].court[f], 0)])) as Count;
  const end = (teams: Seat[][], decidedBy: Result["decidedBy"]): Result => ({ by: "invasion", winners: teams.flat().sort(), ranking: null, decidedBy });
  let tied = best(teamsOf(s), (t) => setsOf(court(t)));
  if (tied.length === 1) return end(tied, "sets");
  tied = best(tied, (t) => Math.max(...t.map((seat) => s.lastPlayed[seat])));
  return end(tied, tied.length === 1 ? "lastPlayed" : "shared");
}

function coronation(s: GameState): Result {
  const ranking = rankFactions(s);
  const teams = teamsOf(s);
  const teamsWith = (seats: Seat[]) => teams.filter((t) => t.some((seat) => seats.includes(seat)));
  const end = (won: Seat[][], decidedBy: Result["decidedBy"]): Result => ({ by: "coronation", winners: won.flat().sort(), ranking, decidedBy });
  // Followers count for each player alone, also in a team: the winner takes their teammate along.
  let tied = best(s.players.map((_, i) => i), (seat) => s.players[seat].court[ranking[0]]);
  if (teamsWith(tied).length === 1) return end(teamsWith(tied), "followers");
  if (ranking[1]) {
    tied = best(tied, (seat) => s.players[seat].court[ranking[1]]);
    if (teamsWith(tied).length === 1) return end(teamsWith(tied), "secondFaction");
  }
  // A team has played all its cards once both players have.
  const emptiedAt = (t: Seat[]) => Math.max(...t.map((seat) => (s.emptied.includes(seat) ? s.emptied.indexOf(seat) : Infinity)));
  const first = best(teamsWith(tied), (t) => -emptiedAt(t));
  return end(first, first.length === 1 ? "firstEmpty" : "shared");
}
