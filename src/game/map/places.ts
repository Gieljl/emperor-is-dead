// Where the pieces lie. Every region has places for single pieces: a loose
// grid inside its borders, clear of its name. The pieces of a region take the
// places nearest its middle, so they lie together as on a table.

import { REGIONS, RegionId } from "../engine/data";
import { ARRAKIS } from "./arrakis";
import { shapeOf } from "./draw";
import { Point, distance, inside } from "./geometry";

/** From one place to the next, and how far a place stays from a border. */
export const STEP = 46;
const CLEAR = 25;
/** The room the name of a region takes, to each side of its middle and above and below. */
const NAME = [140, 24];

export interface Place {
  x: number;
  y: number;
  /** A piece does not lie quite straight: its turn in degrees. */
  turn: number;
}

/** A number from 0 to 1 that is always the same for the same place. */
const chance = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function placesIn(r: RegionId): Place[] {
  const shape = shapeOf(r);
  const [nx, ny] = ARRAKIS.spots[r].name;
  // The middle of the pieces lies under the name.
  const [mx, my] = [nx, ny + 64];
  const found: Place[] = [];
  for (let row = -12; row <= 12; row++) {
    for (let col = -12; col <= 12; col++) {
      // Every other row stands half a step aside, as bricks do: that packs closer.
      const p: Point = [mx + (col + (row & 1 ? 0.5 : 0)) * STEP, my + row * STEP];
      if (!inside(p, shape) || distance(p, shape) < CLEAR) continue;
      if (Math.abs(p[0] - nx) < NAME[0] && Math.abs(p[1] - (ny - 4)) < NAME[1] + 18) continue;
      found.push({ x: p[0] + (chance(col, row) - 0.5) * 7, y: p[1] + (chance(row, col) - 0.5) * 7, turn: (chance(col + 7, row + 3) - 0.5) * 14 });
    }
  }
  return found.sort((a, b) => Math.hypot(a.x - mx, (a.y - my) * 1.25) - Math.hypot(b.x - mx, (b.y - my) * 1.25));
}

const all = new Map<RegionId, Place[]>();
/** The places of a region, the nearest to its middle first. */
export const placesOf = (r: RegionId): Place[] => all.get(r) ?? (all.set(r, placesIn(r)), all.get(r)!);

/** The places n pieces take in a region, in reading order: row by row, from the left. */
export function placesFor(r: RegionId, n: number): Place[] {
  const places = placesOf(r);
  const taken = Array.from({ length: n }, (_, i) => places[i % places.length]);
  return taken.sort((a, b) => Math.round((a.y - b.y) / (STEP * 0.5)) || a.x - b.x);
}

export const leastPlaces = () => Math.min(...REGIONS.map((r) => placesOf(r).length));
