// Playing a card on the screen, one tap at a time. Every way to carry a card
// out (effectsOf) is a short row of things to tap: regions, or followers on
// the map. The screen offers what can come next in at least one of those
// rows, so a player can never build a move the rules do not have.

import { CardId, FACTIONS, Faction, RegionId, SUPPORT_OF } from "../engine/data";
import { Effect, GameState, Seat, effectsOf } from "../engine/engine";

export type Pick = { k: "region"; region: RegionId } | { k: "piece"; region: RegionId; faction: Faction };

export interface Way {
  effect: Effect;
  picks: Pick[];
}

const region = (r: RegionId): Pick => ({ k: "region", region: r });
const piece = (r: RegionId, faction: Faction): Pick => ({ k: "piece", region: r, faction });

export const samePick = (a: Pick, b: Pick) => a.k === b.k && a.region === b.region && (a.k === "region" || a.faction === (b as typeof a).faction);

/** The rows of taps that lead to an effect: more than one where the order of tapping is free. */
function rows(e: Effect): Pick[][] {
  switch (e.t) {
    case "none":
      return [[]];
    case "place":
      return [e.put.map((p) => region(p.region))];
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

/** The factions a card places, in the order their regions are asked for. */
export function placedBy(s: GameState, card: CardId): Faction[] {
  const support = SUPPORT_OF[card];
  if (support) return [support];
  return card === "assemble" ? FACTIONS.filter((f) => s.supply[f] > 0) : [];
}

/** The board while a card is half played: followers already given a region stand there. */
export function previewOf(s: GameState, card: CardId, chosen: Pick[]): GameState {
  const factions = placedBy(s, card);
  if (!factions.length || !chosen.length) return s;
  const next: GameState = JSON.parse(JSON.stringify(s));
  chosen.forEach((p, i) => {
    const f = factions[i];
    const n = SUPPORT_OF[card] ? Math.min(2, next.supply[f]) : 1;
    next.supply[f] -= n;
    next.regions[p.region].followers[f] += n;
  });
  return next;
}
