import { chooseMove } from "../ai/ai";
import { applyMove, newGame } from "../engine/engine";
import { chapterAt, storyOf } from "./story";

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
