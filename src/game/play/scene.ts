// The pieces as they lie on the map. The rules only count the followers of a
// region; on the table each one is a piece with a place of its own, which
// stays where it lies while others come and go. From one position to the next
// this works out which pieces arrive, from where, and which leave.

import { FACTIONS, Faction, REGIONS, RegionId } from "../engine/data";
import { GameState, afterEffect } from "../engine/engine";
import { Place, placesFor, placesOf } from "../map/places";

type At = [number, number];

export interface Laid {
  id: number;
  region: RegionId;
  faction: Faction;
  /** Which of the region's places it lies on. */
  slot: number;
  x: number;
  y: number;
  turn: number;
  /** Where it comes from, when it has just been put down. */
  from?: At;
  /** It came over the map from another region, and not from a hand. */
  slid?: boolean;
}

export interface Gone {
  id: number;
  faction: Faction;
  x: number;
  y: number;
  /** Where it goes: to a court, or to the supply after a power struggle. Without, it is just taken away. */
  to?: At;
  kind?: "court" | "supply";
}

export interface Scene {
  state: GameState;
  pieces: Laid[];
  /** The pieces that have just left the map. */
  gone: Gone[];
  /** The regions whose power struggle was decided in this step: their disc has just been laid. */
  cleared: RegionId[];
  /** The number the next new piece gets. */
  next: number;
}

const wanted = (s: GameState, r: RegionId, f: Faction) => (s.regions[r].result ? 0 : s.regions[r].followers[f]);
/** A place for a piece, and one on top of it when the region is full. */
const lie = (r: RegionId, slot: number): Place => {
  const places = placesOf(r);
  const p = places[slot % places.length];
  return { ...p, y: p.y - 9 * Math.floor(slot / places.length) };
};

/** A position laid out afresh: each region's pieces together, faction by faction in rows. */
export function laidOut(state: GameState, next = 1): Scene {
  const pieces: Laid[] = [];
  for (const r of REGIONS) {
    const factions = FACTIONS.flatMap((f) => Array.from({ length: wanted(state, r, f) }, () => f));
    const places = placesOf(r);
    const taken = placesFor(r, factions.length);
    factions.forEach((faction, i) => pieces.push({ id: next++, region: r, faction, slot: places.indexOf(taken[i]), x: taken[i].x, y: taken[i].y, turn: taken[i].turn }));
  }
  return { state, pieces, gone: [], cleared: [], next };
}

/** More pieces than this changing at once is no move: the position is laid out afresh. */
const MOST = 8;

/**
 * The scene after the position changed. A piece that leaves one region while one of its
 * faction arrives in another has moved there. Other new pieces come from `hand()`,
 * other pieces taken from an undecided region go to `court()`, and those of a region
 * that was decided go to `supply()`. Of pieces that are alike, those of `first` leave
 * before the others, the first of them first: the pieces a player tapped.
 */
export function moved(scene: Scene, state: GameState, hand: (faction: Faction, nth: number) => At, court: (faction: Faction) => At, supply?: () => At, first: number[] = []): Scene {
  let changes = 0;
  for (const r of REGIONS) for (const f of FACTIONS) changes += Math.abs(wanted(state, r, f) - wanted(scene.state, r, f));
  // A power struggle clears a region: that is a few pieces more, and still a move.
  const cleared = REGIONS.filter((r) => state.regions[r].result && !scene.state.regions[r].result);
  if (changes > MOST && cleared.length !== 1) return laidOut(state, scene.next);

  let next = scene.next;
  const pieces: Laid[] = [];
  const left: Laid[] = [];
  const born: Laid[] = [];
  for (const r of REGIONS) {
    const here = scene.pieces.filter((p) => p.region === r);
    const stay: Laid[] = [];
    for (const f of FACTIONS) {
      const mine = here.filter((p) => p.faction === f).map((p) => ({ ...p, from: undefined }));
      const want = wanted(state, r, f);
      // A piece that was tapped goes first; of the others, the last to come is the first to go.
      const rank = (p: Laid) => (first.includes(p.id) ? first.indexOf(p.id) - first.length : 0);
      const go = new Set(mine.map((p, i) => [p, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]).slice(0, Math.max(0, mine.length - want)).map(([p]) => p));
      stay.push(...mine.filter((p) => !go.has(p)));
      left.push(...mine.filter((p) => go.has(p)));
      for (let i = mine.length; i < want; i++) born.push({ id: 0, region: r, faction: f, slot: -1, x: 0, y: 0, turn: 0 });
    }
    pieces.push(...stay);
  }
  /** How many of a faction came from the hand: each lies in a place of its own there. */
  const fromHand = new Map<Faction, number>();
  for (const piece of born) {
    const used = new Set(pieces.filter((p) => p.region === piece.region).map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const place = lie(piece.region, slot);
    const came = left.findIndex((p) => p.faction === piece.faction);
    const nth = fromHand.get(piece.faction) ?? 0;
    if (came < 0) fromHand.set(piece.faction, nth + 1);
    const from: At = came < 0 ? hand(piece.faction, nth) : [left[came].x, left[came].y];
    if (came >= 0) left.splice(came, 1);
    pieces.push({ ...piece, id: next++, slot, x: place.x, y: place.y, turn: place.turn, from, slid: came >= 0 || undefined });
  }
  const gone = left.map((p): Gone => {
    const kind = cleared.includes(p.region) ? "supply" : "court";
    return { id: p.id, faction: p.faction, x: p.x, y: p.y, kind, to: kind === "court" ? court(p.faction) : supply?.() };
  });
  return { state, pieces, gone, cleared, next };
}

/**
 * A move is a card and then a follower to the court. When `next` is the position one
 * such move after `prev`, this is the position between the two, for the screen to show
 * the card first. Null when there is nothing between them to show.
 */
export function between(prev: GameState, next: GameState): GameState | null {
  const play = next.events.find((e) => e.t === "play");
  const summon = next.events.find((e) => e.t === "summon");
  if (play?.t !== "play" || summon?.t !== "summon" || play.effect.t === "none") return null;
  let mid: GameState;
  try {
    mid = afterEffect(prev, play.effect);
  } catch {
    return null;
  }
  // It lies between them only when the summoned follower is all that is still to change.
  const end = JSON.parse(JSON.stringify(mid.regions)) as GameState["regions"];
  end[summon.region].followers[summon.faction]--;
  const same = REGIONS.every((r) => FACTIONS.every((f) => end[r].followers[f] === next.regions[r].followers[f]) && end[r].result === next.regions[r].result);
  return same && mid.order.join() === next.order.join() ? mid : null;
}
