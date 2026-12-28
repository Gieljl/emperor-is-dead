// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./Game";
import { STORAGE_KEY, Saved, replay } from "./saved";
import { DUNE } from "./themes/dune";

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
  return () => act(() => root.unmount());
};
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Saved;

/** Plays the game on screen to its end, by clicking the first thing offered. */
function playOn() {
  for (let i = 0; i < 400 && !$("[data-end]"); i++) {
    if ($("[data-struggle-ok]")) click($("[data-struggle-ok]"));
    else if (i % 3 && $("[data-card]")) {
      click($("[data-card]"));
      for (let taps = 0; taps < 12 && $("[data-confirm]")!.hasAttribute("disabled"); taps++) click($(".edge-choice, .piece-choice"));
      click($("[data-confirm]"));
    } else {
      click($("[data-pass]"));
      if ($("[data-pass-yes]")) click($("[data-pass-yes]"));
    }
  }
}

describe("the game on screen", () => {
  beforeEach(() => localStorage.clear());

  it.each([2, 3, 4])("plays a game for %i from the start to the end, and keeps it", (players) => {
    const close = open();
    click(all("[role=radio]")[players - 2]);
    click($("[data-start]"));
    expect(all("[data-court]")).toHaveLength(players);
    expect(all("[data-card]")).toHaveLength(8);
    playOn();
    expect($("[data-end]")!.textContent).toMatch(/wins?/);
    const saved = stored();
    expect(replay(saved).at(-1)!.result).not.toBeNull();
    close();
    // Opened again, the game is there as it was left.
    const again = open();
    expect($("[data-end]")).not.toBeNull();
    click($("[data-new]"));
    expect($("[data-start]")).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    again();
  });

  it("plays a card step by step, steps back, and takes the move back", () => {
    const close = open();
    click($("[data-start]"));
    click($("[data-card=assemble]"));
    expect($("[data-prompt]")!.textContent).toBe("Choose a region for 1 Fremen.");
    expect(all(".edge-choice")).toHaveLength(8);
    click($(".edge-choice"));
    expect($("[data-prompt]")!.textContent).toBe("Choose a region for 1 Harkonnen.");
    click($("[data-back]"));
    expect($("[data-prompt]")!.textContent).toBe("Choose a region for 1 Fremen.");
    for (let i = 0; i < 3; i++) click($(".edge-choice"));
    expect($("[data-prompt]")!.textContent).toBe("Choose a follower to summon to your court.");
    expect($("[data-confirm]")!.hasAttribute("disabled")).toBe(true);
    click($(".piece-choice"));
    click($("[data-confirm]"));
    expect(stored().moves).toHaveLength(1);
    expect($("[data-news]")!.textContent).toMatch(/^Player 1 plays Assemble: .* Player 1 summons /);
    expect(all("[data-card]")).toHaveLength(8); // the hand of player 2
    click($("[data-menu]"));
    click(all(".menu button").find((b) => b.textContent === "Take back the last move"));
    expect(stored().moves).toHaveLength(0);
    close();
  });

  it("does not open a stored game it cannot play", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, names: ["A", "B"], seed: 1, moves: [{ t: "play", seat: 1, card: "assemble", effect: { t: "none" }, summon: null }] }));
    const close = open();
    expect($("[data-start]")).not.toBeNull();
    close();
  });
});
