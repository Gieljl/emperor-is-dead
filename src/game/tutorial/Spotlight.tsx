// What a step of the tutorial points at gets an outline in the colour of sand,
// between dark edges so that it shows on the map as well as on a card. Nothing
// is covered or tinted, and the outline never takes a tap. Its place is read
// from the page on every frame, so it follows the map as it is dragged and
// zoomed and the hand as it scrolls.

import * as React from "react";
import { regionPath } from "../map/draw";
import { Theme } from "../themes/theme";
import { Spot } from "./lessons";

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Shape = { t: "box"; box: Box; inMap: boolean } | { t: "region"; d: string; matrix: string };

/** Room between a button or card and its outline. */
const PAD = 4;

/** One box round several things, as far as it lies inside `within`. */
function around(els: Element[], within: Element | null): Box | null {
  const rects = els.map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
  if (!rects.length) return null;
  const clip = within?.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
  const left = Math.max(clip.left, Math.min(...rects.map((r) => r.left)) - PAD, 2);
  const top = Math.max(clip.top, Math.min(...rects.map((r) => r.top)) - PAD, 2);
  const right = Math.min(clip.right, Math.max(...rects.map((r) => r.right)) + PAD, innerWidth - 2);
  const bottom = Math.min(clip.bottom, Math.max(...rects.map((r) => r.bottom)) + PAD, innerHeight - 2);
  return right - left > 8 && bottom - top > 8 ? { x: left, y: top, w: right - left, h: bottom - top } : null;
}

const all = (q: string) => [...document.querySelectorAll(q)];

/** The things a spot stands for on the page. */
function elementsOf(spot: Spot, theme: Theme): Element[] {
  switch (spot.k) {
    case "order":
      return all(spot.region ? `[data-order="${spot.region}"]` : "[data-order]");
    case "court":
      return all(`[data-court="${spot.seat}"]`);
    case "hand":
      return all("[data-hand]");
    case "card":
      return all(`[data-hand] [data-card="${spot.card}"]`).slice(0, 1);
    case "pass":
      return all("[data-pass]");
    case "confirm":
      return all("[data-confirm]");
    case "invader":
      return all(`.board [aria-label^="${theme.invader}"]`);
    case "region":
      return all(`.board [data-name="${spot.region}"]`);
  }
}

function shapesOf(spot: Spot, theme: Theme): Shape[] {
  const els = elementsOf(spot, theme);
  if (!els.length) return [];
  if (spot.k === "region") {
    // The name of a region stands in the map's own measures: its outline is drawn through the same lens.
    const m = (els[0] as SVGGraphicsElement).getScreenCTM?.();
    return m ? [{ t: "region", d: regionPath(spot.region), matrix: `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map((n) => +n.toFixed(3)).join(" ")})` }] : [];
  }
  const inMap = !!els[0].closest(".map");
  const within = els[0].closest(inMap ? ".map" : "[data-hand], .order");
  // The places in the order of the struggles lie apart round the map: each has its own outline.
  return (spot.k === "order" ? els.map((el) => [el]) : [els]).flatMap((group) => {
    const box = around(group, within);
    return box ? [{ t: "box" as const, box, inMap }] : [];
  });
}

/** A card further on in the hand, or a region further on in the order, comes into view. */
function bringIntoView(spots: Spot[], theme: Theme) {
  for (const spot of spots)
    if (spot.k === "card" || (spot.k === "order" && spot.region)) {
      const el = elementsOf(spot, theme)[0] as HTMLElement | undefined;
      if (el && !el.closest("svg")) el.scrollIntoView?.({ block: "nearest", inline: "center" });
    }
}

export function Spotlight({ spots, theme }: { spots: Spot[]; theme: Theme }) {
  const [seen, setSeen] = React.useState<{ shapes: Shape[]; map: Box | null }>({ shapes: [], map: null });
  const key = JSON.stringify(spots);
  React.useEffect(() => {
    bringIntoView(spots, theme);
    let last = "";
    let frame = 0;
    const look = () => {
      const map = document.querySelector(".map")?.getBoundingClientRect();
      // Where the guide's card lies over the foot of the map, the outline goes under it as the map does.
      const guide = document.querySelector("[data-guide]")?.getBoundingClientRect();
      const foot = map && guide && guide.top > map.top && guide.top < map.bottom ? guide.top : map?.bottom;
      const next = { shapes: spots.flatMap((s) => shapesOf(s, theme)), map: map ? { x: map.left, y: map.top, w: map.width, h: foot! - map.top } : null };
      const now = JSON.stringify(next);
      if (now !== last) ((last = now), setSeen(next));
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [key, theme]);

  if (!seen.shapes.length) return null;
  const { map } = seen;
  const box = (s: Extract<Shape, { t: "box" }>, i: number) => (
    <g key={i} data-spot="">
      <rect className="spot-edge" x={s.box.x} y={s.box.y} width={s.box.w} height={s.box.h} rx="6" />
      <rect className="spot-line" x={s.box.x} y={s.box.y} width={s.box.w} height={s.box.h} rx="6" />
    </g>
  );
  return (
    <svg className="spot" aria-hidden="true">
      {seen.shapes.map((s, i) => (s.t === "box" && !s.inMap ? box(s, i) : null))}
      {/* What lies on the map is only drawn as far as the map shows. */}
      {map && (
        <svg x={map.x} y={map.y} width={map.w} height={map.h} viewBox={`${map.x} ${map.y} ${map.w} ${map.h}`}>
          {seen.shapes.map((s, i) =>
            s.t === "region" ? (
              <g key={i} data-spot="">
                <path className="spot-edge" d={s.d} transform={s.matrix} />
                <path className="spot-line" d={s.d} transform={s.matrix} />
              </g>
            ) : s.inMap ? (
              box(s, i)
            ) : null,
          )}
        </svg>
      )}
    </svg>
  );
}
