// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./Game";
import { STORAGE_KEY } from "./saved";
import { THEMES } from "./themes/themes";
import { HISTORY_SHOWN, NEWS_TAG_NAME, RELEASES, Release, SEEN_KEY, latestReleases, markNewsSeen, newsOnOpening, unseenReleases } from "./whatsNew";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const rel = (id: string): Release => ({ id, title: id, date: id, items: [] });
const list = ["2027-03-01", "2027-02-01", "2027-01-01", "2026-12-01", "2026-11-01"].map(rel);
const ids = (rs: Release[]) => rs.map((r) => r.id);

beforeEach(() => (localStorage.clear(), sessionStorage.clear()));

describe("what's new", () => {
  it("shows the releases newer than the last one seen, newest first", () => {
    expect(ids(unseenReleases("2027-01-01", true, list))).toEqual(["2027-03-01", "2027-02-01"]);
    expect(unseenReleases("2027-03-01", true, list)).toEqual([]);
  });

  it("shows at most three", () => {
    expect(ids(unseenReleases("2026-11-01", true, list))).toEqual(["2027-03-01", "2027-02-01", "2027-01-01"]);
  });

  it("shows nothing to a new player, and the latest to one from before there was news", () => {
    expect(unseenReleases(null, false, list)).toEqual([]);
    expect(ids(unseenReleases(null, true, list))).toEqual(["2027-03-01"]);
    expect(ids(unseenReleases("gone", true, list))).toEqual(["2027-03-01"]);
  });

  it("marks a new player's device up to date at once", () => {
    expect(newsOnOpening(false)).toEqual([]);
    localStorage.setItem("emperor:names", "[]");
    expect(newsOnOpening(false)).toEqual([]);
  });

  it("shows a returning player the news once, unless the game opens for something else", () => {
    localStorage.setItem("emperor:names", "[]");
    expect(newsOnOpening(true)).toEqual([]);
    expect(ids(newsOnOpening(false))).toEqual([RELEASES[0].id]);
    markNewsSeen();
    expect(newsOnOpening(false)).toEqual([]);
  });

  it("gives every release a unique id, newest first", () => {
    const all = RELEASES.map((r) => r.id);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort().reverse()).toEqual(all);
    for (const r of RELEASES) expect(r.items.length).toBeGreaterThan(0);
  });

  it("gives every line a tag with a name, and keeps the names of the theme out", () => {
    const themed = THEMES.flatMap((t) => [t.title, t.world, ...Object.values(t.factions).map((f) => f.name), ...Object.values(t.regions), ...Object.values(t.cards).map((c) => c.name)]);
    for (const r of RELEASES)
      for (const item of r.items) {
        expect(NEWS_TAG_NAME[item.tag]).toBeTruthy();
        expect(item.text.length).toBeGreaterThan(0);
        for (const name of themed) expect(item.text).not.toContain(name);
      }
  });

  it("keeps a longer history to read again than a popup shows", () => {
    expect(latestReleases()).toEqual(RELEASES.slice(0, HISTORY_SHOWN));
    expect(HISTORY_SHOWN).toBeGreaterThan(3);
  });
});

describe("what's new on screen", () => {
  let box: HTMLElement;
  let close: () => void;
  const popup = () => box.querySelector("[role=dialog][aria-label=\"What's new\"]");
  const click = (el: Element | null | undefined) => act(() => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const open = () => {
    box = document.body.appendChild(document.createElement("div"));
    const root = createRoot(box);
    act(() => root.render(<Game />));
    close = () => (act(() => root.unmount()), box.remove());
  };
  afterEach(() => close());

  it("shows nothing to a new player, who can open it from Settings", () => {
    open();
    expect(popup()).toBeNull();
    expect(localStorage.getItem(SEEN_KEY)).toBe(RELEASES[0].id);
    click(box.querySelector("[data-settings]"));
    click(box.querySelector("[data-whats-new]"));
    expect(popup()!.querySelectorAll("[data-release]").length).toBe(Math.min(RELEASES.length, HISTORY_SHOWN));
    click(popup()!.querySelector("[aria-label=Close]"));
    expect(popup()).toBeNull();
  });

  it("shows a player who was here before the news once, over the game they left", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, names: ["Ada", "Bram"], seed: 3, moves: [] }));
    sessionStorage.setItem("emperor:at", "table");
    open();
    expect(popup()!.querySelector("[data-release]")!.getAttribute("data-release")).toBe(RELEASES[0].id);
    expect(box.querySelector(".table")).not.toBeNull();
    click(popup()!.querySelector("[aria-label=Close]"));
    close();
    open();
    expect(popup()).toBeNull();
  });

  it("opens from Settings in the menu of a game", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, names: ["Ada", "Bram"], seed: 3, moves: [] }));
    sessionStorage.setItem("emperor:at", "table");
    markNewsSeen();
    open();
    expect(popup()).toBeNull();
    click(box.querySelector("[aria-label=Menu]"));
    click(box.querySelector(".menu [data-settings]"));
    click(box.querySelector("[data-whats-new]"));
    expect(popup()).not.toBeNull();
  });
});
