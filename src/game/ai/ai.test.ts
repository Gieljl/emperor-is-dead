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

  // Two computers once played nearly every card in the first struggle and passed for the rest
  // of the game, and at the hard level both passed until the last two struggles.
  it.each([
    ["easy", 10],
    ["normal", 10],
    ["hard", 3],
  ] as const)("spreads its cards over the game at the %s level", (level, games) => {
    const played = Array<number>(8).fill(0);
    for (let g = 0; g < games; g++) {
      const random = makeRng(300 + g);
      let s = newGame(2, g + 1, g % 2);
      while (!s.result) {
        const move = chooseMove(s, level, random);
        if (move.t === "play") played[s.struggle] += 1;
        s = applyMove(s, move);
      }
    }
    const all = played.reduce((a, b) => a + b, 0);
    expect(all).toBeGreaterThan(games * 8);
    expect(played[0]).toBeLessThan(all * 0.45);
    expect(played[6] + played[7]).toBeLessThan(all * 0.6);
  }, 120_000);

  it("plays better at a higher level", () => {
    const [normal, easy] = match("normal", "easy", 60);
    expect(normal).toBeGreaterThan(easy + 15);
    const [hard, other] = match("hard", "normal", 6);
    expect(hard).toBeGreaterThan(other + 2);
  }, 120_000);
});
