// The land of the board as an SVG drawing: a map with contour lines on a dark
// ground. Board.tsx puts the names and the pieces on it. All of it is our own
// drawing.

import { FACTIONS, Faction, HOME, REGIONS, RegionId } from "../engine/data";
import { ARRAKIS } from "./arrakis";
import { contours, flowing, hills } from "./contours";
import { Point, distance, inside, linesOf, outline, pathOf, raggedRing } from "./geometry";

export const NIGHT = "#17212b";
export const PALE = "#f7e8c4";
const SAND = "#c98a4b";

/** Each region's colour, from its lit side to its dark side. The homes have the colour of their faction. */
export const GROUND: Record<RegionId, { light: string; dark: string; ink: string }> = {
  moray: { light: "#36809a", dark: "#225a70", ink: PALE },
  strathclyde: { light: "#f0c67a", dark: "#d3a055", ink: NIGHT },
  lancaster: { light: "#de9356", dark: "#bd6f38", ink: NIGHT },
  northumbria: { light: "#e6d09e", dark: "#c3a971", ink: NIGHT },
  gwynedd: { light: "#b24a3c", dark: "#842d26", ink: PALE },
  warwick: { light: "#fae2a9", dark: "#e2c380", ink: NIGHT },
  essex: { light: "#719464", dark: "#4e6d46", ink: PALE },
  devon: { light: "#b36d49", dark: "#8d4d31", ink: PALE },
};

// PROPOSALS, not to be merged: ?home=wapen, kleur or vaandel shows one of three ways to mark a home.
const LOOK = typeof location === "undefined" ? null : (new URLSearchParams(location.search).get("home") ?? new URLSearchParams(import.meta.env.VITE_TRIAL ?? "").get("home"));
if (LOOK === "kleur")
  Object.assign(GROUND, {
    lancaster: { light: "#e0b470", dark: "#c2924f", ink: NIGHT },
    devon: { light: "#d3ab72", dark: "#b0874f", ink: NIGHT },
  });
const homeOf = (r: RegionId) => FACTIONS.find((f) => HOME[f] === r);

const lines = linesOf(ARRAKIS);
const shape = Object.fromEntries(REGIONS.map((r) => [r, outline(lines, ARRAKIS.regions[r])])) as Record<RegionId, Point[]>;
const coast = outline(lines, ARRAKIS.coast);


/**
 * The landing rock: bare stone in the open sand off the south-east coast, where the invaders come
 * down. It is drawn as the land is, in the grey of no faction, and has a place for a counter for
 * each region that may fall unstable before they invade.
 */
const rock = raggedRing(
  [
    [854, 1156],
    [886, 1114],
    [970, 1122],
    [1052, 1106],
    [1090, 1146],
    [1062, 1196],
    [974, 1208],
    [888, 1194],
  ],
  211,
);
export const LANDING: Point[] = [
  [902, 1152],
  [973, 1164],
  [1044, 1150],
];
/** The outline of the landing rock as points. */
export const landingRock = (): Point[] => rock;
/** The box round the rock: only inside it is a point looked at more closely. */
const rockBox = [Math.min(...rock.map((p) => p[0])), Math.min(...rock.map((p) => p[1])), Math.max(...rock.map((p) => p[0])), Math.max(...rock.map((p) => p[1]))] as const;
const onRock = (x: number, y: number) => x >= rockBox[0] && y >= rockBox[1] && x <= rockBox[2] && y <= rockBox[3] && inside([x, y], rock);
const STONE = { light: "#5d6b78", dark: "#36424e" };

/** The outline of a region, for the screen to light up and to tap. */
export const regionPath = (r: RegionId) => pathOf(shape[r]);
/** The outline of a region as points. */
export const shapeOf = (r: RegionId) => shape[r];

// ------------------------------------------------------------- the land

/** The contour lines of a region: random hills, a little higher towards its middle. */
function land(r: RegionId): string {
  const i = REGIONS.indexOf(r);
  const rough = hills(175 + 20 * (i % 3), 40 + i);
  const [xs, ys] = [shape[r].map((p) => p[0]), shape[r].map((p) => p[1])];
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  const height = (x: number, y: number) => rough(x, y) * 13 + distance([x, y], shape[r]) / 16;
  const d = contours(height, box, 8).map((l) => flowing(l.points)).join("");
  const f = homeOf(r);
  let mark = "";
  if (f && LOOK === "wapen") {
    const [x, y] = ARRAKIS.spots[r].followers;
    mark = `<path d="${PIECE[f]}" transform="translate(${x} ${y - 8}) scale(6.6)" fill="${PALE}" fill-opacity=".17" stroke="${PALE}" stroke-opacity=".6" stroke-width=".6" stroke-linejoin="round"/>`;
  }
  if (f && LOOK === "kleur") mark = `<path d="${regionPath(r)}" fill="none" stroke="${PALE}" stroke-width="30" stroke-linejoin="round"/><path d="${regionPath(r)}" fill="none" stroke="${GROUND[r].dark}" stroke-width="19" stroke-linejoin="round"/>`;
  return `<g clip-path="url(#in-${r})"><path d="${regionPath(r)}" fill="url(#ground-${r})"/><path d="${d}" fill="none" stroke="${NIGHT}" stroke-width="1.5" opacity=".3"/>${mark}</g>`;
}

/** PROPOSAL: a banner planted in a home, pale cloth with the sign of its faction. */
function banners(): string {
  if (LOOK !== "vaandel") return "";
  return FACTIONS.map((f) => {
    const [x, y] = ARRAKIS.spots[HOME[f]].name;
    const cloth = "M-27 -40H27V34L0 16L-27 34Z";
    return `<g transform="translate(${x} ${y - 68})"><path d="${cloth}" transform="translate(5 6)" fill="#0b1014" fill-opacity=".45"/><path d="M-36 -40H36" stroke="${NIGHT}" stroke-width="9" stroke-linecap="round"/><path d="${cloth}" fill="${PALE}" stroke="${NIGHT}" stroke-width="4" stroke-linejoin="round"/><path d="M-36 -40H36" stroke="${GROUND[HOME[f]].dark}" stroke-width="4" stroke-linecap="round"/><path d="${PIECE[f]}" transform="translate(0 -12) scale(1.15)" fill="${GROUND[HOME[f]].dark}"/></g>`;
  }).join("");
}

/** The landing rock, drawn as a region is: its own lines of height on stone. */
function stone(): string {
  const rough = hills(150, 61);
  const height = (x: number, y: number) => rough(x, y) * 9 + distance([x, y], rock) / 10;
  const d = contours(height, rockBox, 6).map((l) => flowing(l.points)).join("");
  const edge = pathOf(rock);
  return `<path d="${edge}" fill="${PALE}" stroke="${PALE}" stroke-width="15" stroke-linejoin="round"/><path d="${edge}" fill="${NIGHT}" stroke="${NIGHT}" stroke-width="8" stroke-linejoin="round"/><g clip-path="url(#in-rock)"><path d="${edge}" fill="url(#ground-rock)"/><path d="${d}" fill="none" stroke="${NIGHT}" stroke-width="1.5" opacity=".35"/></g>`;
}

/** How far the open sand is drawn past the map, for a screen that shows more than the map. */
const BEYOND = 700;

/** Waves of open sand that follow the coast and fade into the dark, as far as a screen may show. */
function desert(): string {
  const [w, h] = ARRAKIS.size;
  const rough = hills(230, 7);
  // Far from the coast every fourth point of it is near enough, and the sand is wide.
  const near = (x: number, y: number, each: number) => {
    let least = Infinity;
    for (let i = 0; i < coast.length; i += each) least = Math.min(least, (coast[i][0] - x) ** 2 + (coast[i][1] - y) ** 2);
    return Math.sqrt(least);
  };
  const toRock = (x: number, y: number) => {
    let least = Infinity;
    for (const [a, b] of rock) least = Math.min(least, (a - x) ** 2 + (b - y) ** 2);
    return Math.sqrt(least);
  };
  const off = (x: number, y: number) => {
    const about = near(x, y, 4);
    return Math.min(toRock(x, y), about > 200 ? about : near(x, y, 1));
  };
  const away = (x: number, y: number) => ((x >= 0 && y >= 0 && x <= w && y <= h && inside([x, y], coast)) || onRock(x, y) ? 0 : off(x, y) / 15 + rough(x, y) * 1.6);
  const byLevel = new Map<number, string>();
  for (const { level, points } of contours(away, [-BEYOND, -BEYOND, w + BEYOND, h + BEYOND], 10)) if (level > 0) byLevel.set(level, (byLevel.get(level) ?? "") + flowing(points));
  const waves = [...byLevel].map(([level, d]) => `<path d="${d}" opacity="${Math.max(0.14, 0.8 - level * 0.035).toFixed(2)}"/>`).join("");
  return `<rect x="${-BEYOND}" y="${-BEYOND}" width="${w + 2 * BEYOND}" height="${h + 2 * BEYOND}" fill="${NIGHT}"/><g fill="none" stroke="${SAND}" stroke-width="1.8">${waves}</g>`;
}

/** Each faction has a shape as well as a colour: a drop of water, a square of iron, a shield. */
export const PIECE: Record<Faction, string> = {
  scottish: "M0 -19C8 -8 14 -1 14 6A14 13 0 0 1 -14 6C-14 -1 -8 -8 0 -19Z",
  welsh: "M-14 -14H14V14H-14Z",
  english: "M-14 -15H14V2Q12 13 0 19Q-12 13 -14 2Z",
};

// The land never changes, so it is drawn once.
let ground = "";
const drawGround = () => {
  const gradients = REGIONS.map((r) => `<linearGradient id="ground-${r}" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="${GROUND[r].light}"/><stop offset="1" stop-color="${GROUND[r].dark}"/></linearGradient><clipPath id="in-${r}"><path d="${regionPath(r)}"/></clipPath>`).join("") + `<linearGradient id="ground-rock" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="${STONE.light}"/><stop offset="1" stop-color="${STONE.dark}"/></linearGradient><clipPath id="in-rock"><path d="${pathOf(rock)}"/></clipPath>`;
  const borders = Object.entries(ARRAKIS.lines)
    .filter(([, l]) => !l.coast)
    .map(([name]) => pathOf(lines[name], false))
    .join("");
  const edge = pathOf(coast);
  return `<defs>${gradients}</defs>${desert()}<path d="${edge}" fill="${PALE}" stroke="${PALE}" stroke-width="19" stroke-linejoin="round"/><path d="${edge}" fill="${NIGHT}" stroke="${NIGHT}" stroke-width="11" stroke-linejoin="round"/>${REGIONS.map(land).join("")}<path d="${borders}" fill="none" stroke="${NIGHT}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>${banners()}${stone()}`;
};

/** The land as SVG markup, to put inside an <svg> with the map's size as its viewBox. */
export const groundMarkup = (): string => (ground ||= drawGround());
