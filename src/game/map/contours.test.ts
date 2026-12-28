import { contours, hills } from "./contours";

describe("contour lines", () => {
  it("go through the points of a whole height, one ring for each on a round hill", () => {
    // A round hill on a plain at height 0.5, so that only the hill has whole heights.
    const hill = (x: number, y: number) => Math.max(0.5, 4.5 - Math.hypot(x, y) / 10);
    const rings = contours(hill, [-50, -50, 50, 50], 4);
    expect(rings.map((r) => r.level).sort()).toEqual([1, 2, 3, 4]);
    for (const { level, points } of rings) {
      expect(points[0]).toEqual(points.at(-1));
      for (const [x, y] of points) expect(Math.abs(hill(x, y) - level)).toBeLessThan(0.1);
    }
  });
  it("the same seed gives the same hills", () => {
    expect(hills(100, 3)(12, 34)).toBe(hills(100, 3)(12, 34));
    expect(hills(100, 3)(12, 34)).not.toBe(hills(100, 4)(12, 34));
  });
});
