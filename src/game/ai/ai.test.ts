import { applyMove, newGame } from "../engine/engine";
import { makeRng } from "../engine/rng";
import { LEVELS, Level, chooseMove } from "./ai";

/** Games between two levels, each beginning as often: the wins of the first and of the second. */
function match(a: Level, b: Level, games: number) {
  const wins = [0, 0];
  for (let g = 0; g < games; g++) {
    const random = makeRng(1000 + g);
    const levels = g % 2 ? [b, a] : [a, b];
    let s = newGame(2, g + 1);
    while (!s.result) s = applyMove(s, chooseMove(s, levels[s.turn], random));
    if (s.result.winners.length === 1) wins[levels[s.result.winners[0]] === a ? 0 : 1] += 1;
  }
  return wins;
}

describe("the computer", () => {
  it.each([2, 3, 4])("plays whole games for %i by the rules, at every level", (players) => {
    for (const level of LEVELS) {
      const random = makeRng(players * 10);
      let s = newGame(players, players + 40);
      // applyMove throws on a move the rules do not have.
      for (let turns = 0; !s.result; turns++) {
        expect(turns).toBeLessThan(400);
        s = applyMove(s, chooseMove(s, level, random));
      }
    }
  }, 120_000);

  it("plays better at a higher level", () => {
    const [normal, easy] = match("normal", "easy", 20);
    expect(normal).toBeGreaterThan(easy + 5);
    const [hard, other] = match("hard", "normal", 6);
    expect(hard).toBeGreaterThan(other + 2);
  }, 120_000);
});
