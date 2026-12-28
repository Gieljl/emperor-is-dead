// Playing a card on the screen, one tap at a time. Every way to carry a card
// out (effectsOf) is a short row of things to tap: regions, or followers on
// the map. The screen offers what can come next in at least one of those
// rows, so a player can never build a move the rules do not have.

import { CardId, FACTIONS, Faction, RegionId, SUPPORT_OF } from "../engine/data";
import { Effect, GameState, Seat, effectsOf } from "../engine/engine";

/** A region, a follower on the map, or a follower from the supply put into a region. */
export type Pick = { k: "region"; region: RegionId } | { k: "piece"; region: RegionId; faction: Faction } | { k: "put"; region: RegionId; faction: Faction };

export interface Way {
  effect: Effect;
  picks: Pick[];
}

const region = (r: RegionId): Pick => ({ k: "region", region: r });
const piece = (r: RegionId, faction: Faction): Pick => ({ k: "piece", region: r, faction });

export const samePick = (a: Pick, b: Pick) => a.k === b.k && a.region === b.region && (a.k === "region" || a.faction === (b as typeof a).faction);

/** Every order of a few things. */
const orders = <T>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

/** The rows of taps that lead to an effect: more than one where the order of tapping is free. */
function rows(e: Effect): Pick[][] {
  switch (e.t) {
    case "none":
      return [[]];
    case "place":
      // The followers lie on the card, and go to the map in the order the player takes them up.
      return orders(e.put).map((put) => put.map((p): Pick => ({ k: "put", region: p.region, faction: p.faction })));
    case "negotiate":
      return [
        [region(e.swap[0]), region(e.swap[1]), region(e.disc)],
        [region(e.swap[1]), region(e.swap[0]), region(e.disc)],
      ];
    case "swap": {
      const alone = piece(e.from, e.give);
      const [a, b] = e.take.map((f) => piece(e.to, f));
      // One for one: either follower first. One for two: the one that goes alone first.
      if (!b) return [[alone, a], [a, alone]];
      return e.take[0] === e.take[1] ? [[alone, a, b]] : [[alone, a, b], [alone, b, a]];
    }
  }
}

/** Every way to play the card, as rows of taps. */
export const waysOf = (s: GameState, seat: Seat, card: CardId): Way[] => effectsOf(s, seat, card).flatMap((effect) => rows(effect).map((picks) => ({ effect, picks })));

/** After these taps: what can be tapped next, or the effect when the row is complete. */
export function nextPicks(ways: Way[], chosen: Pick[]): { choices: Pick[]; done: Effect | null } {
  const open = ways.filter((w) => chosen.every((p, i) => w.picks[i] && samePick(w.picks[i], p)));
  const done = open.find((w) => w.picks.length === chosen.length);
  const choices: Pick[] = [];
  for (const w of open) {
    const next = w.picks[chosen.length];
    if (next && !choices.some((c) => samePick(c, next))) choices.push(next);
  }
  return { choices, done: done ? done.effect : null };
}

/** The factions a card takes from the supply. */
export function placedBy(s: GameState, card: CardId): Faction[] {
  const support = SUPPORT_OF[card];
  if (support) return [support];
  return card === "assemble" ? FACTIONS.filter((f) => s.supply[f] > 0) : [];
}

/** How many followers of a faction the card puts down together. */
export const putTogether = (s: GameState, card: CardId, f: Faction) => (SUPPORT_OF[card] ? Math.min(2, s.supply[f]) : 1);

/** The followers of the card that have no region yet: they lie on the card. */
export const onCard = (s: GameState, card: CardId, chosen: Pick[]): Faction[] => placedBy(s, card).filter((f) => !chosen.some((p) => p.k === "put" && p.faction === f));

/** The board while a card is half played: followers already given a region stand there. */
export function previewOf(s: GameState, card: CardId, chosen: Pick[]): GameState {
  const puts = chosen.filter((p) => p.k === "put");
  if (!puts.length) return s;
  const next: GameState = JSON.parse(JSON.stringify(s));
  for (const p of puts) {
    const n = putTogether(next, card, p.faction);
    next.supply[p.faction] -= n;
    next.regions[p.region].followers[p.faction] += n;
  }
  return next;
}
