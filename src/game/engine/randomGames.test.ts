// Whole games of random moves, to check what must hold after every one of them.

import { FACTIONS, REGIONS } from "./data";
import { Count, GameState, afterEffect, applyMove, effectsOf, newGame, summonsOf, total } from "./engine";
import { makeRng } from "./rng";

describe("random games", () => {
  it("10,000 of them end with a result and never lose a follower", { timeout: 300_000 }, () => {
    const ends: Record<string, number> = {};
    for (let seed = 1; seed <= 10_000; seed++) {
      const rng = makeRng(seed);
      const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];
      let s = newGame(2 + (seed % 3), seed);
      const all = (x: GameState): Count => {
        const sum = { ...x.supply };
        for (const f of FACTIONS) {
          for (const r of REGIONS) sum[f] += x.regions[r].followers[f];
          for (const p of x.players) sum[f] += p.court[f];
        }
        return sum;
      };
      const start = all(s);
      let turns = 0;
      while (!s.result) {
        const seat = s.turn;
        const hand = s.players[seat].hand;
        if (!hand.length || rng() < 0.4) s = applyMove(s, { t: "pass", seat });
        else {
          const card = pick(hand);
          const effect = pick(effectsOf(s, seat, card));
          s = applyMove(s, { t: "play", seat, card, effect, summon: pick(summonsOf(afterEffect(s, effect))) ?? null });
        }
        const now = all(s);
        for (const f of FACTIONS) if (now[f] !== start[f]) throw new Error(`seed ${seed}: ${f} followers changed`);
        for (const r of REGIONS) {
          const { followers, result } = s.regions[r];
          if (result && total(followers)) throw new Error(`seed ${seed}: followers in resolved ${r}`);
          if (FACTIONS.some((f) => followers[f] < 0)) throw new Error(`seed ${seed}: fewer than none in ${r}`);
        }
        if (++turns > 500) throw new Error(`seed ${seed}: no end`);
      }
      if (!s.result.winners.length) throw new Error(`seed ${seed}: no winner`);
      ends[s.result.by] = (ends[s.result.by] ?? 0) + 1;
    }
    expect(ends.invasion).toBeGreaterThan(0);
    expect(ends.coronation).toBeGreaterThan(0);
  });
});
