// Lines of equal height, as on a hiking map: a smooth random landscape and
// the lines through all its points of the same height.

import { makeRng } from "../engine/rng";
import { Point } from "./geometry";

export type Height = (x: number, y: number) => number;

/** Smooth hills between -1 and 1, about `size` across. The same seed gives the same hills. */
export function hills(size: number, seed: number): Height {
  const N = 64;
  const layer = (salt: number) => {
    const rng = makeRng(seed * 977 + salt);
    const at = Array.from({ length: N * N }, () => rng() * 2 - 1);
    const v = (i: number, j: number) => at[(((j % N) + N) % N) * N + (((i % N) + N) % N)];
    const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    return (x: number, y: number) => {
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [u, w] = [ease(x - i), ease(y - j)];
      return (v(i, j) * (1 - u) + v(i + 1, j) * u) * (1 - w) + (v(i, j + 1) * (1 - u) + v(i + 1, j + 1) * u) * w;
    };
  };
  const [a, b, c] = [layer(1), layer(2), layer(3)];
  return (x, y) => (a(x / size, y / size) + b((2 * x) / size, (2 * y) / size) * 0.5 + c((4 * x) / size, (4 * y) / size) * 0.22) / 1.72;
}

/** The lines where the height is a whole number, in a box, as chains of points; `step` is how finely it looks. */
export function contours(height: Height, [x0, y0, x1, y1]: readonly [number, number, number, number], step: number): { level: number; points: Point[] }[] {
  const [cols, rows] = [Math.ceil((x1 - x0) / step) + 1, Math.ceil((y1 - y0) / step) + 1];
  const h = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => height(x0 + i * step, y0 + j * step) + 1e-6));
  // Per level, which points on the grid's sides follow each other; a side is named by its cell and direction.
  const links = new Map<number, Map<string, string[]>>();
  const place = new Map<string, Point>();
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const [a, b, c, d] = [h[j][i], h[j][i + 1], h[j + 1][i + 1], h[j + 1][i]];
      for (let level = Math.ceil(Math.min(a, b, c, d)); level <= Math.max(a, b, c, d); level++) {
        const cross: string[] = [];
        const side = (p: number, q: number, name: string, at: (t: number) => Point) => {
          if (p < level === q < level) return;
          const key = `${level}:${name}`;
          if (!place.has(key)) place.set(key, at((level - p) / (q - p)));
          cross.push(key);
        };
        const [x, y] = [x0 + i * step, y0 + j * step];
        side(a, b, `h${i},${j}`, (t) => [x + t * step, y]);
        side(b, c, `v${i + 1},${j}`, (t) => [x + step, y + t * step]);
        side(d, c, `h${i},${j + 1}`, (t) => [x + t * step, y + step]);
        side(a, d, `v${i},${j}`, (t) => [x, y + t * step]);
        const next = links.get(level) ?? links.set(level, new Map()).get(level)!;
        const join = (p: string, q: string) => {
          next.set(p, [...(next.get(p) ?? []), q]);
          next.set(q, [...(next.get(q) ?? []), p]);
        };
        // Four crossings: a saddle. Which way the two lines go is decided by the height in the middle.
        if (cross.length === 4) {
          const together = (a + b + c + d) / 4 >= level === a >= level;
          join(cross[0], cross[together ? 1 : 3]);
          join(cross[2], cross[together ? 3 : 1]);
        } else if (cross.length === 2) join(cross[0], cross[1]);
      }
    }
  const out: { level: number; points: Point[] }[] = [];
  for (const [level, next] of links) {
    const seen = new Set<string>();
    const walk = (start: string) => {
      const points: Point[] = [];
      for (let at: string | undefined = start; at; at = next.get(at)!.find((k) => !seen.has(k))) {
        seen.add(at);
        points.push(place.get(at)!);
      }
      return points;
    };
    // Open lines first, from an end; what is left are closed rings.
    for (const [key, to] of next) if (to.length === 1 && !seen.has(key)) out.push({ level, points: walk(key) });
    for (const key of next.keys())
      if (!seen.has(key)) {
        const ring = walk(key);
        out.push({ level, points: [...ring, ring[0]] });
      }
  }
  return out.filter((l) => l.points.length > 5);
}

/** A flowing line along the points: each second point is only bent towards. */
export function flowing(points: Point[]): string {
  const p = points.filter((_, i) => i % 2 === 0 || i === points.length - 1);
  const f = (n: number) => n.toFixed(0);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${f(p[i][0])} ${f(p[i][1])} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${f(p.at(-1)![0])} ${f(p.at(-1)![1])}`;
}
