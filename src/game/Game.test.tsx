// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { tempo } from "./Board";
import { Game, pace } from "./Game";
import { STORAGE_KEY, Saved, replay } from "./saved";
import { DUNE } from "./themes/dune";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// The map shows a move in steps that take time; these tests are about the taps, and do not wait for them.
const SETTLE = pace.settle;
beforeEach(() => {
  pace.settle = 0;
  tempo.card = 0;
});

let box: HTMLElement;
const $ = (q: string) => box.querySelector<HTMLElement>(q);
const all = (q: string) => [...box.querySelectorAll<HTMLElement>(q)];
const click = (el: Element | null | undefined) => act(() => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const open = () => {
  box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  act(() => root.render(<Game theme={DUNE} />));
  // From the homepage: on with the game that is kept, or to where a new one starts.
  const way = $("[data-continue]") ?? $("[data-play]");
  if (way) click(way);
  return () => act(() => root.unmount());
};
/** Who plays a seat: "" for a person, or a level of the computer. */
const seatIs = (seat: number, kind: string) =>
  act(() => {
    const select = $(`[data-kind="${seat}"]`) as HTMLSelectElement;
    select.value = kind;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const people = (players: number) => {
  click(all("[role=radio]")[players - 2]);
  for (let i = 1; i < players; i++) seatIs(i, "");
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
  beforeEach(() => (localStorage.clear(), sessionStorage.clear()));

  it.each([2, 3, 4])("plays a game for %i from the start to the end, and keeps it", (players) => {
    const close = open();
    people(players);
    click($("[data-start]"));
    expect(all("[data-court]")).toHaveLength(players);
    expect(all("[data-card]")).toHaveLength(8);
    playOn();
    expect($("[data-end]")!.textContent).toMatch(/wins?/);
    const saved = stored();
    expect(replay(saved).at(-1)!.result).not.toBeNull();
    // The landing rock has a counter for each unstable region, and a free place for the others.
    const fallen = Object.values(replay(saved).at(-1)!.regions).filter((r) => r.result === "unstable").length;
    expect($("[data-landing]")!.getAttribute("data-landing")).toBe(String(fallen));
    expect($("[data-landing]")!.querySelectorAll(".landing-free")).toHaveLength(3 - fallen);
    close();
    // Opened again, the game is there as it was left.
    const again = open();
    expect($("[data-end]")).not.toBeNull();
    click($("[data-new]"));
    expect($("[data-start]")).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    again();
    // The first of them also draws the land, which a slow machine takes seconds over.
  }, 30_000);

  it("darkens what cannot be chosen, brings a region near at a tap, and puts the map back at a tap beside it", () => {
    const close = open();
    people(2);
    click($("[data-start]"));
    expect(all(".edge-rest")).toHaveLength(0);
    click($("[data-card=scottishSupport]"));
    // One region can be chosen: it has come up, and the other seven are dark.
    expect(all(".edge-choice")).toHaveLength(1);
    expect(all(".edge-shade")).toHaveLength(1);
    expect(all(".edge-rest")).toHaveLength(7);
    click($("[data-back]"));
    click($("[data-card=manoeuvre]"));
    // A follower is tapped itself, or its region first.
    expect(all(".piece-choice").length).toBeGreaterThan(0);
    const region = $(".edge-near")!.dataset.near!;
    click($(".edge-near"));
    expect($(".board")!.dataset.near).toBe(region);
    expect(all(".edge-near")).toHaveLength(0);
    // A tap in the region that is near, where no follower lies, changes nothing: the card stays up.
    click($(".edge-held"));
    expect($(".board")!.dataset.near).toBe(region);
    expect($("[data-prompt]")!.textContent).toBe("Choose a follower to move.");
    click($("[data-away]"));
    expect($(".board")!.dataset.near).toBeUndefined();
    expect($("[data-prompt]")!.textContent).toBe("Choose a follower to move.");
    // A follower chosen in a region that is near puts the map back too.
    click($(".edge-near"));
    click($(`[data-piece^="${region}:"].piece-choice`));
    expect($(".board")!.dataset.near).toBeUndefined();
    expect(all(".piece-taken")).toHaveLength(1);
    close();
  });

  it("chooses and moves the very follower that was tapped, of followers that are alike", () => {
    const close = open();
    people(2);
    click($("[data-start]"));
    click($("[data-card=manoeuvre]"));
    // Of followers that are alike in a region, the last is tapped.
    const kinds = [...new Set(all(".piece-choice").map((p) => p.dataset.piece!))];
    const kind = kinds.find((k) => all(`[data-piece="${k}"]`).length > 1)!;
    const alike = all(`[data-piece="${kind}"]`);
    const ids = alike.map((p) => p.dataset.id!);
    const id = ids.at(-1)!;
    click(alike.at(-1));
    expect(all(".piece-taken")).toHaveLength(1);
    expect($(`[data-id="${id}"] .piece-taken`)).not.toBeNull();
    // Back, and the first of them: now that one, and it is the one that goes when the swap is made.
    click($("[data-back]"));
    click($(`[data-id="${ids[0]}"]`));
    expect($(`[data-id="${id}"] .piece-taken`)).toBeNull();
    expect($(`[data-id="${ids[0]}"] .piece-taken`)).not.toBeNull();
    click(all(".piece-choice").find((p) => p.dataset.piece!.split(":")[1] !== kind.split(":")[1]));
    expect($(`[data-id="${ids[0]}"]`)).toBeNull();
    expect(ids.slice(1).every((x) => $(`[data-id="${x}"]`)!.dataset.piece === kind)).toBe(true);
    close();
  });

  it("plays a card step by step, steps back, and takes the move back", () => {
    const close = open();
    people(2);
    click($("[data-start]"));
    // A card that was only taken up goes back into the hand with a tap beside it.
    click($("[data-card=assemble]"));
    expect($("[data-chosen=assemble]")).not.toBeNull();
    click($(".map"));
    expect($("[data-chosen]")).toBeNull();
    expect(all("[data-hand] [data-card]")).toHaveLength(8);
    click($("[data-card=assemble]"));
    // The card is taken up, and its three followers lie on it: the first is taken up to go to the map.
    expect($("[data-hand]")).toBeNull();
    expect($("[data-chosen=assemble] .face-text")!.textContent).toBe(DUNE.cards.assemble.text);
    expect(all("[data-tray]").map((t) => t.dataset.tray)).toEqual(["scottish", "welsh", "english"]);
    const supply = () => all("[data-supply]").map((n) => Number(n.dataset.n));
    expect(supply()).toEqual(Object.values(replay(stored())[0].supply).map((n) => n - 1));
    const other = ", or take up another follower from the card";
    expect($("[data-prompt]")!.textContent).toBe(`Choose a region for 1 Fremen${other}.`);
    expect(all(".edge-choice")).toHaveLength(8);
    click($(".edge-choice"));
    expect($("[data-prompt]")!.textContent).toBe(`Choose a region for 1 Harkonnen${other}.`);
    expect(all("[data-tray]")).toHaveLength(2);
    // With a follower placed, a tap beside the card leaves it up.
    click($(".map"));
    expect($("[data-chosen=assemble]")).not.toBeNull();
    click($("[data-back]"));
    expect($("[data-prompt]")!.textContent).toBe(`Choose a region for 1 Fremen${other}.`);
    // In the order the player wants: the Atreides first, then the Fremen, and the Harkonnen that is left.
    click($("[data-take=english]"));
    expect($("[data-take=english]")!.getAttribute("aria-pressed")).toBe("true");
    expect($("[data-prompt]")!.textContent).toBe(`Choose a region for 1 Atreides${other}.`);
    click($(".edge-choice"));
    expect(all("[data-tray]").map((t) => t.dataset.tray)).toEqual(["scottish", "welsh"]);
    click($(".edge-choice"));
    expect($("[data-prompt]")!.textContent).toBe("Choose a region for 1 Harkonnen.");
    expect($("[data-take]")).toBeNull();
    click($(".edge-choice"));
    expect(all("[data-tray]")).toHaveLength(0);
    expect($("[data-prompt]")!.textContent).toBe("Choose a follower to summon to your court.");
    expect($("[data-confirm]")!.hasAttribute("disabled")).toBe(true);
    // The follower chosen for the court stays in its region, held up, until the move is confirmed.
    const pieces = all("[data-piece]").length;
    const court = () => all('[data-court="0"] .court-n').map((n) => n.getAttribute("aria-label")).join();
    const before = court();
    const id = $(".piece-choice")!.dataset.id;
    click($(".piece-choice"));
    expect($(`[data-id="${id}"] .piece-taken`)).not.toBeNull();
    expect(all("[data-piece]")).toHaveLength(pieces);
    expect(all(".piece-summon, .piece-summon-held")).toHaveLength(0);
    expect(court()).toBe(before);
    click($("[data-confirm]"));
    // Then it goes to the court, from where it hung.
    expect(all("[data-piece]")).toHaveLength(pieces - 1);
    expect(all(".piece-summon-held")).toHaveLength(1);
    expect(court()).not.toBe(before);
    // Its number in the court rolls on from the old one, when the follower is there.
    expect(all('[data-court="0"] [data-rolls]')).toHaveLength(1);
    const rolling = $('[data-court="0"] [data-rolls]')!;
    expect(Number(rolling.querySelector(".court-in")!.textContent)).toBe(Number(rolling.dataset.was) + 1);
    expect(stored().moves).toHaveLength(1);
    // The card lies on the player's pile, face up for everyone, with the number of cards played.
    expect(all("[data-pile]").map((p) => [p.dataset.pile, p.dataset.last])).toEqual(expect.arrayContaining([["1", "assemble"], ["0", undefined]]));
    expect($("[data-pile='1']")!.getAttribute("aria-label")).toBe("7 cards in the hand. 1 played, the last one Assemble.");
    // Each action has a message of its own: the card first, the follower taken to the court after it.
    expect($("[data-news]")!.textContent).toMatch(/^Player 1 plays Assemble: [^.]*\. $/);
    expect(all("[data-card]")).toHaveLength(8); // the hand of player 2
    click($("[data-menu]"));
    click(all(".menu button").find((b) => b.textContent!.trim() === "Take back the last move"));
    expect(stored().moves).toHaveLength(0);
    close();
  });

  it("looks back through the timeline and the log, a move at a time", () => {
    const close = open();
    people(2);
    click($("[data-start]"));
    // Two passes decide the first region; a third move opens the second struggle.
    click($("[data-pass]"));
    click($("[data-pass]"));
    click($("[data-pass-yes]"));
    click($("[data-struggle-ok]"));
    click($("[data-pass]"));
    // History is a button on the map. Nothing but the move between two arrows stands under the map at first.
    expect(localStorage.getItem("emperor:look-back")).toBeNull();
    click($("[data-history]"));
    expect($("[data-band]")!.textContent).toBe(" History move 3 of 3");
    expect($("[data-history]")).toBeNull();
    expect($("[data-hand]")).toBeNull();
    expect($("[data-now]")!.textContent).toMatch(/ passes$/);
    expect($("[data-timeline]")).toBeNull();
    expect($("[data-log]")).toBeNull();
    expect($("[data-later]")!.hasAttribute("disabled")).toBe(true);
    click($("[data-earlier]"));
    expect($("[data-prompt]")!.textContent).toBe("move 2 of 3");
    // The timeline is turned on with its button on the map, and stands under the move.
    click($("[data-timeline-button]"));
    expect($("[data-timeline-button]")!.getAttribute("aria-pressed")).toBe("true");
    expect($("[data-now]")).not.toBeNull();
    expect(all(".tl-mark")).toHaveLength(3);
    expect(all(".tl-part")).toHaveLength(2);
    expect($("[role=slider]")!.getAttribute("aria-valuetext")).toBe("Struggle 1, move 2 of 3");
    // With the log too, the timeline stands between the arrows: the log marks the move.
    click($("[data-log-button]"));
    expect($("[data-now]")).toBeNull();
    expect($("[data-timeline]")).not.toBeNull();
    expect(all("[data-told]")).toHaveLength(3);
    expect(all("[data-log] h3").map((h) => h.textContent)).toEqual([expect.stringMatching(/^Struggle 1 /), expect.stringMatching(/^Struggle 2 /)]);
    expect($("[aria-current=step]")!.getAttribute("data-told")).toBe("2");
    expect($("[data-told='2']")!.parentElement!.textContent).toMatch(/unstable|take/);
    // A tap on a line shows that moment.
    click($("[data-told='1']"));
    expect($("[data-prompt]")!.textContent).toBe("move 1 of 3");
    expect($("[role=slider]")!.getAttribute("aria-valuenow")).toBe("1");
    click($("[data-earlier]"));
    expect($("[data-prompt]")!.textContent).toBe("the start of the game");
    expect($("[data-earlier]")!.hasAttribute("disabled")).toBe(true);
    expect($("[data-here]")).toBeNull();
    // The arrow keys step too.
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })));
    expect($("[aria-current=step]")!.getAttribute("data-told")).toBe("2");
    // The log alone needs no arrows: its lines are tapped.
    click($("[data-timeline-button]"));
    expect($("[data-look]")).toBeNull();
    expect($("[data-log]")).not.toBeNull();
    // The cross on the band goes back to the game, and what was turned on is remembered.
    click($("[data-leave-history]"));
    expect($("[data-band]")).toBeNull();
    expect($("[data-log]")).toBeNull();
    expect(all("[data-card]")).toHaveLength(8);
    expect(stored().moves).toHaveLength(3);
    close();
    const again = open();
    click($("[data-history]"));
    expect($("[data-log]")).not.toBeNull();
    expect($("[data-timeline]")).toBeNull();
    // Escape leaves too.
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect($("[data-band]")).toBeNull();
    again();
  });

  it("dims the court of who passed, and tells of a power struggle after the map has shown it", () => {
    vi.useFakeTimers();
    pace.settle = SETTLE;
    const close = open();
    people(2);
    click($("[data-start]"));
    expect(all("[data-passed]")).toHaveLength(0);
    click($("[data-pass]"));
    expect(all("[data-passed]").map((c) => c.dataset.court)).toEqual(["0"]);
    click($("[data-pass]"));
    click($("[data-pass-yes]"));
    // The disc lies on the map at once; the popup waits for the followers to leave.
    expect(all("[data-disc]")).toHaveLength(1);
    expect(all("[data-passed]")).toHaveLength(0);
    expect($("[data-struggle-ok]")).toBeNull();
    act(() => vi.advanceTimersByTime(SETTLE));
    expect($("[data-struggle-ok]")).not.toBeNull();
    close();
    vi.useRealTimers();
  });

  it("plays against the computer, which answers by itself, and takes both moves back", () => {
    vi.useFakeTimers();
    const close = open();
    seatIs(1, "normal");
    click($("[data-start]"));
    click($("[data-pass]"));
    expect($("[data-prompt]")!.textContent).toBe("Computer is thinking.");
    // The person's hand stays in view while the computer thinks, and cannot be played.
    expect(all("[data-card]:disabled")).toHaveLength(8);
    act(() => vi.advanceTimersByTime(pace.think));
    expect(stored().moves).toHaveLength(2);
    expect($("[data-news]")!.textContent).toMatch(/^Computer p/);
    // The news goes away by itself, also where it had more than one message.
    act(() => vi.advanceTimersByTime(20000));
    expect($("[data-news]")).toBeNull();
    expect(stored().moves).toHaveLength(2);
    expect(all("[data-card]")).toHaveLength(8);
    click($("[data-menu]"));
    click(all(".menu button").find((b) => b.textContent!.trim() === "Take back the last move"));
    expect(stored().moves).toHaveLength(0);
    // To the end: the person passes every turn, the computer plays on.
    for (let i = 0; i < 200 && !$("[data-end]"); i++) {
      if ($("[data-struggle-ok]")) click($("[data-struggle-ok]"));
      else if ($("[data-pass]")) {
        click($("[data-pass]"));
        if ($("[data-pass-yes]")) click($("[data-pass-yes]"));
      } else act(() => vi.advanceTimersByTime(pace.think));
    }
    expect($("[data-end]")!.textContent).toMatch(/wins?/);
    close();
    vi.useRealTimers();
    // The computer thinks through a whole game here: that takes a slow machine more than the usual time.
  }, 60_000);

  it("opens a game from before the computer", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, names: ["A", "B"], seed: 1, moves: [{ t: "pass", seat: 0 }] }));
    const close = open();
    expect($("[data-prompt]")!.textContent).toBe("B: play a card or pass.");
    close();
  });

  it("does not open a stored game it cannot play", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, names: ["A", "B"], seed: 1, moves: [{ t: "play", seat: 1, card: "assemble", effect: { t: "none" }, summon: null }] }));
    const close = open();
    expect($("[data-start]")).not.toBeNull();
    close();
  });
});
