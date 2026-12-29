import { chooseMove } from "../ai/ai";
import { applyMove, newGame } from "../engine/engine";
import { chapterAt, perAction, storyOf } from "./story";

/** A whole game by the computer, every position of it. */
function game(players: number, seed: number) {
  const states = [newGame(players, seed)];
  while (!states.at(-1)!.result) states.push(applyMove(states.at(-1)!, chooseMove(states.at(-1)!, "easy")));
  return states;
}

describe("the game told back", () => {
  it.each([2, 3, 4])("tells every move of a game for %i once, in order, under its struggle", (players) => {
    const states = game(players, 11 + players);
    const story = storyOf(states);
    const moves = story.flatMap((c) => c.moves);
    expect(moves.map((m) => m.step)).toEqual(states.slice(1).map((_, i) => i + 1));
    expect(story.map((c) => c.n)).toEqual(story.map((_, i) => i));
    for (const chapter of story) {
      // A struggle ends with the move that decides it, and with no other.
      expect(chapter.moves.findIndex((m) => m.struggle)).toBe(chapter.moves.length - 1);
      expect(chapter.result).toBe(chapter.moves.at(-1)!.struggle!.result);
      expect(chapter.region).toBe(chapter.moves.at(-1)!.struggle!.region);
      for (const m of chapter.moves) {
        expect(m.seat).toBe(states[m.step - 1].turn);
        expect(chapterAt(story, m.step)).toBe(chapter);
      }
    }
    expect(moves.at(-1)!.end).toEqual(states.at(-1)!.result);
    expect(moves.filter((m) => m.end)).toHaveLength(1);
  });

  it("names the region a struggle is about now, while it is not decided", () => {
    const start = newGame(2, 3);
    expect(storyOf([start])).toEqual([]);
    const next = applyMove(start, { t: "pass", seat: start.turn });
    const [chapter] = storyOf([start, next]);
    expect(chapter).toMatchObject({ n: 0, region: next.order[0], moves: [{ step: 1, seat: start.turn }] });
    expect(chapter.result).toBeUndefined();
    expect(chapter.moves[0].play).toBeUndefined();
  });
});

describe("a card and its summons as two steps", () => {
  it.each([2, 3, 4])("gives a game for %i one more position for every summons, and tells both under the same struggle", (players) => {
    const states = game(players, 11 + players);
    const summons = states.filter((s) => s.events.some((e) => e.t === "summon")).length;
    expect(summons).toBeGreaterThan(0);
    const steps = perAction(states);
    expect(steps).toHaveLength(states.length + summons);
    expect(steps.at(-1)!.regions).toEqual(states.at(-1)!.regions);
    // Nothing that happened is told twice or left out.
    expect(steps.flatMap((s) => s.events)).toEqual(states.slice(1).flatMap((s) => s.events));
    const story = storyOf(steps);
    const moves = story.flatMap((c) => c.moves);
    for (const [i, m] of moves.entries()) {
      if (!m.summon) continue;
      // The summons stands alone, right after its card, by the same player, and the court grows only then.
      expect(m.play).toBeUndefined();
      const card = moves[i - 1];
      expect(card.play && !card.summon && card.seat === m.seat).toBe(true);
      expect(chapterAt(story, card.step)).toBe(chapterAt(story, m.step));
      const before = steps[card.step].players[m.seat];
      expect(before.court).toEqual(steps[card.step - 1].players[m.seat].court);
      expect(before.hand).toEqual(steps[m.step].players[m.seat].hand);
      expect(steps[m.step].players[m.seat].court[m.summon.faction]).toBe(before.court[m.summon.faction] + 1);
    }
  });
});
