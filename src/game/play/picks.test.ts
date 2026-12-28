import { CARDS, CardId } from "../engine/data";
import { GameState, afterEffect, applyMove, effectsOf, newGame, summonsOf } from "../engine/engine";
import { makeRng } from "../engine/rng";
import { Pick, nextPicks, previewOf, waysOf } from "./picks";

/** Every row of taps the screen can be led through, with the effect it ends in. */
function paths(s: GameState, card: CardId) {
  const ways = waysOf(s, s.turn, card);
  const out: { picks: Pick[]; effect: unknown }[] = [];
  const walk = (chosen: Pick[]) => {
    const { choices, done } = nextPicks(ways, chosen);
    if (done) out.push({ picks: chosen, effect: done });
    else for (const c of choices) walk([...chosen, c]);
  };
  walk([]);
  return out;
}

describe("playing a card tap by tap", () => {
  it("reaches every effect of the rules and nothing else, in 300 positions of random games", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = makeRng(seed);
      const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];
      let s = newGame(2 + (seed % 3), seed);
      for (let turn = 0; turn < 5 && !s.result; turn++) {
        for (const card of CARDS) {
          const legal = effectsOf(s, s.turn, card).map((e) => JSON.stringify(e));
          const reached = paths(s, card).map((p) => JSON.stringify(p.effect));
          expect(new Set(reached), `seed ${seed} ${card}`).toEqual(new Set(legal));
        }
        const hand = s.players[s.turn].hand;
        const card = pick(hand);
        const effect = pick(effectsOf(s, s.turn, card));
        s = applyMove(s, { t: "play", seat: s.turn, card, effect, summon: pick(summonsOf(afterEffect(s, effect))) ?? null });
      }
    }
  }, 60_000);
  it("a card without effect is complete without a tap", () => {
    const s = newGame(2, 1);
    s.supply = { scottish: 0, welsh: 0, english: 0 };
    expect(nextPicks(waysOf(s, 0, "assemble"), [])).toEqual({ choices: [], done: { t: "none" } });
  });
  it("shows the followers that already have a region, and ends as the effect does", () => {
    const s = newGame(2, 3);
    const way = waysOf(s, 0, "assemble")[7];
    const half = previewOf(s, "assemble", way.picks.slice(0, 1));
    expect(half.regions[way.picks[0].region].followers.scottish).toBe(s.regions[way.picks[0].region].followers.scottish + 1);
    expect(previewOf(s, "assemble", way.picks).regions).toEqual(afterEffect(s, way.effect).regions);
    const support = waysOf(s, 0, "welshSupport")[0];
    expect(previewOf(s, "welshSupport", support.picks).regions).toEqual(afterEffect(s, support.effect).regions);
  });
});
