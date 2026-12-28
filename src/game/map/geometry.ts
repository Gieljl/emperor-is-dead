// Turns a rough plan of a map (corner points, and the lines between them)
// into ragged shapes. Two regions that border share one line, so they always
// fit together exactly.

import { RegionId } from "../engine/data";
import { makeRng } from "../engine/rng";

export type Point = readonly [number, number];

export interface Plan {
  size: Point;
  corners: Record<string, Point>;
  /** Lines from corner to corner, by name, with any points in between. `coast` is the rough outer edge. */
  lines: Record<string, { from: string; to: string; via?: Point[]; coast?: boolean }>;
  /** The lines round each region in order; "-" in front of one goes along it backwards. */
  regions: Record<RegionId, string[]>;
  /** The outer edge all the way round. */
  coast: string[];
  /** Where the name of each region goes, and its followers: the disc takes their place. */
  spots: Record<RegionId, { name: Point; followers: Point }>;
}

/** A ragged line between two points: halve it again and again, each time a little off the middle. */
function ragged(a: Point, b: Point, rough: number, rng: () => number): Point[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length < 9) return [a];
  const off = (rng() - 0.5) * length * rough;
  const mid: Point = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / length) * off, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / length) * off];
  return [...ragged(a, mid, rough, rng), ...ragged(mid, b, rough, rng)];
}

export function linesOf(plan: Plan): Record<string, Point[]> {
  return Object.fromEntries(
    Object.entries(plan.lines).map(([name, { from, to, via = [], coast }], i) => {
      const rng = makeRng(97 + i * 31);
      const stops = [plan.corners[from], ...via, plan.corners[to]];
      const points = stops.slice(1).flatMap((p, j) => ragged(stops[j], p, coast ? 0.26 : 0.2, rng));
      return [name, [...points, plan.corners[to]]];
    }),
  );
}

/** A closed shape with a ragged edge, through the points given: a rock that stands apart from the land. */
export function raggedRing(stops: Point[], seed: number): Point[] {
  const rng = makeRng(seed);
  return stops.flatMap((p, i) => ragged(p, stops[(i + 1) % stops.length], 0.26, rng));
}

/** Joins lines into one closed shape. */
export function outline(lines: Record<string, Point[]>, names: string[]): Point[] {
  return names.flatMap((n) => (n.startsWith("-") ? [...lines[n.slice(1)]].reverse() : lines[n]).slice(0, -1));
}

export const pathOf = (points: Point[], closed = true) => "M" + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + (closed ? "Z" : "");

export function inside([x, y]: Point, shape: Point[]): boolean {
  let is = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [[ax, ay], [bx, by]] = [shape[i], shape[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is;
  }
  return is;
}

/** How far a point is from the nearest point of a line. */
export const distance = ([x, y]: Point, line: Point[]) => Math.min(...line.map(([a, b]) => Math.hypot(a - x, b - y)));
