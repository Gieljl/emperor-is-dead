// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vitest";
import { Game } from "./Game";
import { SIGN_NAMES } from "./pieces";
import { STORAGE_KEY } from "./saved";
import { THEMES } from "./themes/themes";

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
  act(() => root.render(<Game />));
  return () => (act(() => root.unmount()), box.remove());
};
const GOING = { v: 1, names: ["Ada", "Computer"], computers: [null, "normal"], seed: 1, moves: [] };

describe("the menus", () => {
  beforeEach(() => (localStorage.clear(), sessionStorage.clear(), delete document.documentElement.dataset.still));

  it("opens on the homepage, with one main button that leads to a new game", () => {
    const close = open();
    expect($("[data-home-page]")).not.toBeNull();
    expect(all(".btn-main")).toHaveLength(1);
    expect($("[data-continue]")).toBeNull();
    click($("[data-play]"));
    // Nothing is going on: the start opens on a new game, and what starts it is in sight.
    expect($("[data-camp]")!.dataset.camp).toBe("device");
    expect(all(".btn-main")).toHaveLength(1);
    expect($(".start [data-start]")).not.toBeNull();
    click($("[data-tab-games]"));
    expect($("[data-camp]")!.textContent).toContain("No games in progress.");
    click($("[data-home]"));
    expect($("[data-home-page]")).not.toBeNull();
    close();
  });

  it("lists the game on this device among the games in progress, and goes on with it", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(GOING));
    const close = open();
    expect($(".home-going")!.textContent).toBe("Against the computer, normal. Struggle 1 of 8: Arrakeen");
    click($("[data-play]"));
    expect($("[data-camp]")!.dataset.camp).toBe("games");
    expect($("[data-resume]")!.textContent).toContain("Against the computer, normal");
    // A new game would take its place, and the start says so.
    click($("[data-tab-device]"));
    expect($(".start")!.textContent).toContain("This replaces your game in progress on this device.");
    click($("[data-tab-games]"));
    click($("[data-resume]"));
    expect($("[data-hand]")).not.toBeNull();
    // The menu leads back, and the game waits.
    click($("[data-menu]"));
    expect(all("[data-menu-items] button").every((b) => b.querySelector("svg"))).toBe(true);
    click($("[data-menu-items] [data-leave]"));
    expect($("[data-resume]")).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).names).toEqual(GOING.names);
    close();
  });

  it("opens again where the page was left", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(GOING));
    let close = open();
    click($("[data-continue]"));
    expect($("[data-hand]")).not.toBeNull();
    close();
    close = open();
    expect($("[data-hand]")).not.toBeNull();
    close();
  });

  it("has the rulebook in chapters and Settings behind their buttons, at the start and in a game", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(GOING));
    let close = open();
    click($("[data-rules]"));
    const chapters = all("[data-chapter]");
    expect(chapters.length).toBeGreaterThan(4);
    for (const chapter of chapters) {
      click(chapter);
      expect($("[data-rules-page]")!.dataset.rulesPage).toBe(chapter.dataset.chapter);
      expect($("[data-rules-page]")!.textContent!.length).toBeGreaterThan(80);
    }
    // The last chapter explains every button with a sign.
    expect(all("[data-button-guide] li").length).toBeGreaterThan(10);
    click($("[aria-label=Close]"));
    click($("[data-settings]"));
    click($("[data-animations=off]"));
    expect(document.documentElement.dataset.still).toBe("");
    click($("[data-animations=on]"));
    expect(document.documentElement.dataset.still).toBeUndefined();
    click($("[aria-label=Close]"));
    // The theme: another name for the game and everything in it, at once and after the page is loaded again.
    const [first, second] = THEMES;
    expect($("h1")!.textContent).toBe(first.title);
    click($("[data-settings]"));
    expect($(`[data-theme=${first.id}]`)!.getAttribute("aria-checked")).toBe("true");
    click($(`[data-theme=${second.id}]`));
    click($("[aria-label=Close]"));
    expect($("h1")!.textContent).toBe(second.title);
    expect(document.title).toBe(second.title);
    expect(box.textContent).toContain(second.regions.moray);
    expect(box.textContent).not.toContain(first.world);
    close();
    close = open();
    expect($("h1")!.textContent).toBe(second.title);
    click($("[data-settings]"));
    click($(`[data-theme=${first.id}]`));
    click($("[aria-label=Close]"));
    expect($("h1")!.textContent).toBe(first.title);
    click($("[data-continue]"));
    click($("[data-menu]"));
    click($("[data-menu-items] [data-settings]"));
    expect($("[data-settings-page]")).not.toBeNull();
    close();
  });

  it("draws every sign", () => {
    expect(new Set(SIGN_NAMES).size).toBe(SIGN_NAMES.length);
    expect(SIGN_NAMES.length).toBeGreaterThan(25);
  });
});
