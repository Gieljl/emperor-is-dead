import { describe, expect, it } from "vitest";
import { CARDS, FACTIONS, REGIONS } from "../engine/data";
import { DUNE } from "./dune";
import { THEMES, themeOf } from "./themes";
import { WARDEN } from "./warden";

const namesOf = (t: (typeof THEMES)[number]) => [t.title, t.world, t.invader, ...REGIONS.map((r) => t.regions[r]), ...FACTIONS.map((f) => t.factions[f].name), ...CARDS.map((c) => t.cards[c].name)];

describe("the themes", () => {
  it("each have an id of their own, and a name for everything", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) {
      const names = namesOf(t);
      for (const name of names) expect(name).toBeTruthy();
      // No two things of a theme are called the same, so a sentence never leaves open which is meant.
      expect(new Set(names).size).toBe(names.length);
      for (const c of CARDS) expect(t.cards[c].text.length).toBeGreaterThan(20);
    }
  });

  it("open the first one for a device that chose nothing, or a theme that is no longer there", () => {
    expect(themeOf("")).toBe(THEMES[0]);
    expect(themeOf("gone")).toBe(THEMES[0]);
    expect(themeOf(WARDEN.id)).toBe(WARDEN);
  });

  it("keep a setting of our own free of every name of the other", () => {
    const theirs = namesOf(DUNE).flatMap((name) => name.split(" ")).filter((word) => word.length > 3);
    const ours = [...namesOf(WARDEN), WARDEN.tagline, WARDEN.throne, ...CARDS.map((c) => WARDEN.cards[c].text)].join(" ");
    for (const word of theirs) expect(ours).not.toContain(word);
  });
});
