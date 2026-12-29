// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { tempo } from "../Board";
import { Game, pace } from "../Game";
import { STORAGE_KEY, Saved, replay } from "../saved";
import { DUNE } from "../themes/dune";
import { LESSONS, LESSONS_VERSION, lessonsDone } from "./lessons";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

let box: HTMLElement;
const $ = (q: string) => box.querySelector<HTMLElement>(q);
const all = (q: string) => [...box.querySelectorAll<HTMLElement>(q)];
const click = (el: Element | null | undefined) => act(() => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const open = () => {
  box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  act(() => root.render(<Game theme={DUNE} />));
  return () => act(() => (root.unmount(), box.remove()));
};
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Saved;
/** The step the lesson is at. */
const step = () => stored().tutorial?.step ?? -1;
const cards = () => all("[data-hand]:not([data-away]) [data-card]:not([disabled])");
const said = () => ($("[data-guide-text]") ?? $(".orders [data-prompt]"))?.textContent ?? "";

/**
 * Follows the guide like someone who taps the only thing that can be tapped.
 * Stops where a lesson asks which way to go on, or at step `stopAt`.
 */
function follow(stopAt = Infinity) {
  for (let i = 0; i < 300; i++) {
    if (!$("[data-lesson]") || step() >= stopAt || $("[data-guide-play-on]")) return;
    const offered = all(".edge-choice, .piece-choice");
    if ($("[data-struggle-ok]")) click($("[data-struggle-ok]"));
    else if ($("[data-pass-yes]")) click($("[data-pass-yes]"));
    else if ($("[data-guide-next]")) click($("[data-guide-next]"));
    else if (offered.length) {
      // The lesson leaves one thing to tap: one region, or the followers of one power in one region.
      expect(new Set(offered.map((el) => el.getAttribute("data-region") ?? el.getAttribute("data-piece"))).size).toBe(1);
      click(offered[0]);
    } else if ($("[data-confirm]:not([disabled])")) click($("[data-confirm]"));
    else if (cards().length) {
      expect(new Set(cards().map((el) => el.getAttribute("data-card"))).size).toBe(1);
      click(cards()[0]);
    } else if ($("[data-pass]:not([disabled])")) click($("[data-pass]"));
    else act(() => vi.advanceTimersByTime(pace.think));
  }
  throw new Error(`The lesson stands still at step ${step()}: ${said()}`);
}

describe("the tutorial on screen", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers();
    pace.settle = 0;
    tempo.card = 0;
  });
  afterEach(() => vi.useRealTimers());

  it("is the main button of the homepage for someone new, and a plain one after a lesson", () => {
    let close = open();
    expect($("[data-learn]")!.className).toContain("btn-main");
    expect(all(".btn-main")).toHaveLength(1);
    expect($("[data-lessons]")).toBeNull();
    close();
    localStorage.setItem("emperor:lessons", JSON.stringify(["first"]));
    close = open();
    expect($("[data-learn]")).toBeNull();
    expect($("[data-play]")!.className).toContain("btn-main");
    click($("[data-lessons]"));
    expect(all("[data-lesson]").map((el) => el.textContent)).toEqual(["1. Your first turns", "2. The end of a game"]);
    click($('[data-lesson="end"]'));
    expect(stored().tutorial).toEqual({ lesson: "end", step: 0, v: LESSONS_VERSION });
    expect($(".table")!.getAttribute("data-lesson")).toBe("end");
    close();
  });

  it("is found where games start too, and says so when a lesson would replace a game", () => {
    const close = open();
    click($("[data-play]"));
    click($("[data-lessons]"));
    expect($(".popup")!.textContent).not.toContain("replaces");
    click($(".popup [aria-label=Close]"));
    click($("[data-start]"));
    click($("[data-menu]"));
    click($("[data-leave]"));
    // The game waits among the games in progress; a lesson would take its place.
    click($("[data-lessons]"));
    expect($(".popup")!.textContent).toContain("A lesson replaces your game in progress on this device.");
    click($('[data-lesson="first"]'));
    click($("[data-menu]"));
    expect($("[data-leave]")).toBeNull();
    click($("[data-end-game]"));
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    close();
  });

  it("plays both lessons through, one after the other, with one thing to tap at a time", () => {
    const close = open();
    click($("[data-learn]"));
    expect($(".table")!.getAttribute("data-lesson")).toBe("first");
    // While a step is only read the hand makes way for the guide, and nothing can be played or passed.
    expect(cards()).toHaveLength(0);
    expect($("[data-pass]")!.hasAttribute("disabled")).toBe(true);
    follow();
    expect(step()).toBe(LESSONS.first.steps.length - 1);
    expect(replay(stored()).at(-1)!.regions.devon.result).toBe("english");
    expect(lessonsDone()).toEqual([]);
    click($("[data-guide-next]"));
    expect(lessonsDone()).toEqual(["first"]);
    expect($(".table")!.getAttribute("data-lesson")).toBe("end");
    follow(LESSONS.end.steps.length - 1);
    // The game is over: the guide tells how, and has the only way on.
    expect(replay(stored()).at(-1)!.result).toMatchObject({ by: "coronation", winners: [0] });
    expect($("[data-new]")).toBeNull();
    expect(all(".btn-main")).toHaveLength(1);
    expect($("[data-guide-next]")!.textContent).toBe("Finish");
    click($("[data-guide-next]"));
    expect(lessonsDone()).toEqual(["first", "end"]);
    expect($("[data-start]")).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    close();
  });

  it("says what to tap beside the card that is played, and only the lesson's follower can be taken up", () => {
    const close = open();
    click($("[data-learn]"));
    const play = LESSONS.first.steps.findIndex((s) => s.k === "play");
    follow(play);
    expect($("[data-guide]")!.getAttribute("data-at")).toBe("above");
    click(cards()[0]);
    expect($("[data-guide]")).toBeNull();
    expect(said()).toContain("Fremen first");
    // Another follower on the card cannot be taken up in its place.
    click($('[data-tray="english"]'));
    expect(said()).toContain("Fremen first");
    expect(all(".edge-choice").map((el) => el.getAttribute("data-region"))).toEqual(["northumbria"]);
    click($(".edge-choice"));
    expect(said()).toContain("Harkonnen");
    // Back takes the tap back, and the words with it.
    click($("[data-back]"));
    expect(said()).toContain("Fremen first");
    close();
  });

  it("goes on where it was left, and starts again from the menu", () => {
    let close = open();
    click($("[data-learn]"));
    const pass = LESSONS.first.steps.findIndex((s) => s.k === "pass");
    follow(pass);
    expect(stored().moves).toHaveLength(2);
    close();
    close = open();
    expect(step()).toBe(pass);
    expect($("[data-pass]")!.hasAttribute("disabled")).toBe(false);
    expect(cards()).toHaveLength(0);
    click($("[data-menu]"));
    click($("[data-lesson-again]"));
    expect(step()).toBe(0);
    expect(stored().moves).toHaveLength(0);
    // Back from a step after a move returns to the game as it stood.
    follow(pass + 2);
    expect(replay(stored()).at(-1)!.regions.devon.result).toBe("english");
    click($("[data-guide-back]"));
    expect(step()).toBe(pass);
    expect(replay(stored()).at(-1)!.regions.devon.result).toBeNull();
    close();
  });

  it("leaves a game to play on after the first lesson", () => {
    const close = open();
    click($("[data-learn]"));
    follow();
    click($("[data-guide-play-on]"));
    expect($("[data-guide]")).toBeNull();
    expect(stored().tutorial).toBeUndefined();
    expect(lessonsDone()).toEqual(["first"]);
    // The same game, with every card and Pass to choose from again.
    expect(replay(stored()).at(-1)!.regions.devon.result).toBe("english");
    expect(cards().length).toBe(7);
    expect($("[data-pass]")!.hasAttribute("disabled")).toBe(false);
    close();
  });

  it("can be left from the menu", () => {
    const close = open();
    click($("[data-learn]"));
    click($("[data-menu]"));
    click($("[data-end-game]"));
    expect($("[data-start]")).toBeTruthy();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    close();
  });
});
