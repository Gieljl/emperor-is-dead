import { BORDERS, REGIONS } from "../engine/data";
import { ARRAKIS } from "./arrakis";
import { distance, inside, linesOf, outline } from "./geometry";

describe("the map of Arrakis", () => {
  const lines = linesOf(ARRAKIS);
  const shapes = Object.fromEntries(REGIONS.map((r) => [r, outline(lines, ARRAKIS.regions[r])]));
  const names = (r: (typeof REGIONS)[number]) => ARRAKIS.regions[r].map((l) => l.replace("-", ""));

  it("has the borders of the rules and no others", () => {
    const shared = REGIONS.flatMap((a, i) => REGIONS.slice(i + 1).filter((b) => names(a).some((l) => names(b).includes(l))).map((b) => [a, b].sort().join("-")));
    expect(shared.sort()).toEqual(BORDERS.map(([a, b]) => [a, b].sort().join("-")).sort());
  });
  it("shows every border clearly: none is shorter than 120 of the map's 1000", () => {
    for (const [name, l] of Object.entries(ARRAKIS.lines)) {
      if (l.coast) continue;
      const [a, b] = [ARRAKIS.corners[l.from], ARRAKIS.corners[l.to]];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1]), name).toBeGreaterThanOrEqual(120);
    }
  });
  it("closes every region: each line starts where the one before it ends", () => {
    for (const r of REGIONS) {
      const ends = ARRAKIS.regions[r].map((n) => {
        const l = ARRAKIS.lines[n.replace("-", "")];
        return n.startsWith("-") ? [l.to, l.from] : [l.from, l.to];
      });
      ends.forEach(([from], i) => expect(from, `${r} ${ARRAKIS.regions[r][i]}`).toBe(ends.at(i - 1)![1]));
    }
  });
  it("has the place for the name and the followers inside the region, clear of its edge", () => {
    for (const r of REGIONS)
      for (const [spot, room] of [["name", 30], ["followers", 45]] as const) {
        const at = ARRAKIS.spots[r][spot];
        expect(inside(at, shapes[r]), `${r} ${spot}`).toBe(true);
        expect(distance(at, shapes[r]), `${r} ${spot}`).toBeGreaterThan(room);
      }
  });
});
