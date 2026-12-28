import { replay } from "../src/game/saved";
import { MOMENTS } from "./moments";

describe("the moments of the trial version", () => {
  it.each(Object.keys(MOMENTS))("%s opens as a game the rules allow", (at) => {
    const saved = MOMENTS[at]("normal", 7);
    if (at === "start") return expect(saved).toBeNull();
    const state = replay(saved!).at(-1)!;
    expect(!!state.result).toBe(at === "end" || at === "lesson2-end");
    if (!state.result) expect(state.turn).toBe(0);
  }, 60_000);
});
