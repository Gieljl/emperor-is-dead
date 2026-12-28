import { BORDERS, REGIONS } from "../engine/data";
import { ARRAKIS } from "./arrakis";
import { LANDING, inStore, landingRock, storeRock } from "./draw";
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
  it("has a landing rock that stands apart: in the open sand, clear of the coast, with its places on it", () => {
    const coast = outline(lines, ARRAKIS.coast);
    const rock = landingRock();
    for (const p of rock) {
      expect(inside(p, coast)).toBe(false);
      expect(distance(p, coast)).toBeGreaterThan(20);
      // The bottom of the board is the bottom of the map; the round cards stand to the right of it.
      expect(p[1]).toBeLessThan(ARRAKIS.size[1] - 60);
    }
    expect(LANDING).toHaveLength(3);
    for (const p of LANDING) {
      expect(inside(p, rock)).toBe(true);
      expect(distance(p, rock)).toBeGreaterThan(24);
    }
    // The counters lie beside each other, not on each other.
    expect(Math.hypot(LANDING[0][0] - LANDING[1][0], LANDING[0][1] - LANDING[1][1])).toBeGreaterThan(60);
    expect(Math.hypot(LANDING[1][0] - LANDING[2][0], LANDING[1][1] - LANDING[2][1])).toBeGreaterThan(60);
  });
  it("the followers of the supply lie on its rock, well away from its edge, however many there are", () => {
    const rock = storeRock();
    for (const n of [1, 5, 7, 12, 18])
      for (let i = 0; i < 3; i++)
        for (let k = 0; k <= n; k++) {
          const p = inStore(i, k, n + 1);
          expect(inside(p, rock), `row ${i}, ${k} of ${n}`).toBe(true);
          // Half a follower and as much again between it and the edge.
          expect(distance(p, rock), `row ${i}, ${k} of ${n}`).toBeGreaterThan(40);
        }
    // And the rock keeps off the coast.
    const coast = outline(linesOf(ARRAKIS), ARRAKIS.coast);
    for (const p of rock) expect(distance(p, coast)).toBeGreaterThan(20);
  });
});
