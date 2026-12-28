import { FACTIONS, REGIONS, followersPerFaction } from "../engine/data";
import { GameState, applyMove, contested, setsOf, summonsOf, afterEffect } from "../engine/engine";
import { nextPicks, samePick, waysOf } from "../play/picks";
import { Saved, replay } from "../saved";
import { DUNE } from "../themes/dune";
import { LESSONS, LESSONS_VERSION, LESSON_IDS, Lesson, afterMove, goToStep, movesBefore, startLesson, stepBefore, tapOf, upToDate, wordsOf } from "./lessons";

/** Plays a lesson as the screen lets the player: only what each step offers. Returns the game after every step. */
function play(lesson: Lesson): GameState[] {
  const states = [lesson.start()];
  for (const step of lesson.steps) {
    let g = states.at(-1)!;
    // The player is only asked something on their own turn.
    if (step.k !== "watch" && !g.result) expect(g.turn).toBe(0);
    if (step.k === "watch") expect(g.turn).toBe(1);
    if (step.k === "pass") g = applyMove(g, { t: "pass", seat: 0 });
    if (step.k === "watch") g = applyMove(g, step.reply);
    if (step.k === "play") {
      // Every tap the step asks for is one the screen offers at that moment.
      const ways = waysOf(g, 0, step.card);
      step.picks.forEach((pick, i) => expect(nextPicks(ways, step.picks.slice(0, i)).choices.some((c) => samePick(c, pick))).toBe(true));
      const effect = nextPicks(ways, step.picks).done!;
      expect(effect).toBeTruthy();
      expect(summonsOf(afterEffect(g, effect))).toContainEqual(step.summon);
      g = applyMove(g, { t: "play", seat: 0, card: step.card, effect, summon: step.summon });
    }
    states.push(g);
  }
  return states;
}

describe("the lessons of the tutorial", () => {
  it.each(LESSON_IDS)("%s starts with every follower of the game somewhere", (id) => {
    const g = LESSONS[id].start();
    for (const f of FACTIONS) {
      const onMap = REGIONS.reduce((n, r) => n + g.regions[r].followers[f], 0);
      expect(onMap + g.supply[f] + g.players.reduce((n, p) => n + p.court[f], 0)).toBe(followersPerFaction(2));
    }
    for (const r of REGIONS) if (g.regions[r].result) expect(FACTIONS.every((f) => g.regions[r].followers[f] === 0)).toBe(true);
    expect(g.players).toHaveLength(2);
  });

  it.each(LESSON_IDS)("%s has words for every step, and a sentence for every tap", (id) => {
    for (const step of LESSONS[id].steps) {
      if (step.k === "play") {
        expect(step.say.picks).toHaveLength(step.picks.length);
        let sel = { picks: [] as typeof step.picks, summon: null as typeof step.summon | null };
        expect(wordsOf(step, null, DUNE).text).toBeTruthy();
        for (const pick of step.picks) {
          expect(tapOf(step, sel)).toEqual(pick);
          expect(wordsOf(step, sel, DUNE).text).toBeTruthy();
          sel = { ...sel, picks: [...sel.picks, pick] };
        }
        expect(tapOf(step, sel)).toEqual({ k: "piece", ...step.summon });
        expect(tapOf(step, { ...sel, summon: step.summon })).toBeNull();
      }
      const { title, text } = wordsOf(step, null, DUNE);
      expect(title.length).toBeGreaterThan(2);
      expect(text).not.toMatch(/undefined/);
      // The guide's card grows upward over the foot of the map: no further than a card taken up does.
      expect(text.length).toBeLessThan(step.k === "read" ? 230 : 150);
      // While a card is played the words stand beside it, in a narrow column on a small phone.
      if (step.k === "play") for (const say of [...step.say.picks, step.say.summon, step.say.confirm]) expect(say(DUNE).length).toBeLessThanOrEqual(80);
    }
  });

  it("the first lesson: a tie is broken with Assemble, and the first region goes to the player's power", () => {
    const start = LESSONS.first.start();
    const firstRegion = contested(start)!;
    expect(firstRegion).toBe("devon");
    expect(start.regions.devon.followers).toEqual({ scottish: 0, welsh: 2, english: 2 });
    expect(start.players[0].court).toEqual({ scottish: 0, welsh: 0, english: 2 });
    expect(start.order.at(-1)).toBe("northumbria");
    const end = play(LESSONS.first).at(-1)!;
    expect(end.regions.devon.result).toBe("english");
    expect(end.players[0].court.english).toBe(3);
    expect(end.result).toBeNull();
    expect(end.turn).toBe(0);
    expect(contested(end)).toBe("strathclyde");
  });

  it("the second lesson: left alone it ends in an invasion that the computer wins", () => {
    let g = LESSONS.end.start();
    expect(setsOf(g.players[1].court)).toBeGreaterThan(setsOf(g.players[0].court));
    g = applyMove(applyMove(g, { t: "pass", seat: 0 }), { t: "pass", seat: 1 });
    expect(g.result).toMatchObject({ by: "invasion", winners: [1], decidedBy: "sets" });
  });

  it("the second lesson: without Negotiate the power that wins last is the computer's", () => {
    const lesson = LESSONS.end;
    const negotiate = lesson.steps.findIndex((s) => s.k === "play" && s.card === "negotiate");
    let g = play(lesson)[negotiate];
    for (let i = 0; i < 12 && !g.result; i++) g = applyMove(g, { t: "pass", seat: g.turn });
    expect(g.result).toMatchObject({ by: "coronation", winners: [1], ranking: ["welsh", "english", "scottish"] });
  });

  it("the second lesson: played as written it ends in a coronation that the player wins", () => {
    const states = play(LESSONS.end);
    const end = states.at(-1)!;
    expect(end.result).toMatchObject({ by: "coronation", winners: [0], decidedBy: "followers" });
    expect(end.result!.ranking![0]).toBe("english");
    expect(end.order.slice(5)).toEqual(["northumbria", "devon", "warwick"]);
    // The game is over before the last two steps, which only look back on it.
    expect(states.at(-3)!.result).toBeTruthy();
  });

  it.each(LESSON_IDS)("%s: a move ends the step that asked for it, and Back returns to the game as it stood", (id) => {
    const lesson = LESSONS[id];
    const states = play(lesson);
    let saved: Saved = startLesson(id, "Ada");
    lesson.steps.forEach((step, i) => {
      expect(saved.tutorial!.step).toBe(i);
      expect(saved.moves).toHaveLength(movesBefore(lesson, i));
      expect(replay(saved).at(-1)).toEqual(states[i]);
      if (i === lesson.steps.length - 1) return;
      if (step.k === "read") saved = goToStep(saved, i + 1);
      else {
        const before = states[i];
        const move =
          step.k === "pass"
            ? ({ t: "pass", seat: 0 } as const)
            : step.k === "watch"
              ? step.reply
              : ({ t: "play", seat: 0, card: step.card, effect: nextPicks(waysOf(before, 0, step.card), step.picks).done!, summon: step.summon } as const);
        saved = afterMove({ ...saved, moves: [...saved.moves, move] });
      }
    });
    // Back from the end, step by step: never onto a turn of the computer.
    for (let i = saved.tutorial!.step; ; ) {
      const to = stepBefore(lesson, i);
      if (to === null) break;
      expect(lesson.steps[to].k).not.toBe("watch");
      saved = goToStep(saved, to);
      expect(replay(saved).at(-1)).toEqual(states[to]);
      i = to;
    }
    expect(saved.moves).toHaveLength(0);
  });

  it("a lesson saved under another script, or at a step it does not have, starts again", () => {
    const saved = goToStep(startLesson("end", "Ada"), 2);
    expect(upToDate(saved)).toBe(saved);
    expect(upToDate({ ...saved, tutorial: { ...saved.tutorial!, v: LESSONS_VERSION - 1 } }).tutorial).toEqual({ lesson: "end", step: 0, v: LESSONS_VERSION });
    expect(upToDate({ ...saved, tutorial: { ...saved.tutorial!, step: 99 } }).tutorial!.step).toBe(0);
    // A step further on than its moves allow.
    expect(upToDate({ ...saved, tutorial: { ...saved.tutorial!, step: 7 } })).toMatchObject({ moves: [], tutorial: { step: 0 } });
    const plain: Saved = { v: 1, names: ["a", "b"], seed: 1, moves: [] };
    expect(upToDate(plain)).toBe(plain);
  });
});
