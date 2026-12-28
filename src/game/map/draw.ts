// The board as an SVG drawing: a map with contour lines on a dark ground and,
// when a game is given, its pieces. All of it is our own drawing.

import { FACTIONS, Faction, REGIONS, RegionId } from "../engine/data";
import { GameState, contested, unstable } from "../engine/engine";
import { Theme } from "../themes/theme";
import { ARRAKIS } from "./arrakis";
import { contours, flowing, hills } from "./contours";
import { Point, distance, inside, linesOf, outline, pathOf } from "./geometry";

const NIGHT = "#17212b";
const PALE = "#f7e8c4";
const SAND = "#c98a4b";

/** Each region's colour, from its lit side to its dark side. The homes have the colour of their faction. */
const GROUND: Record<RegionId, { light: string; dark: string; ink: string }> = {
  moray: { light: "#36809a", dark: "#225a70", ink: PALE },
  strathclyde: { light: "#f0c67a", dark: "#d3a055", ink: NIGHT },
  lancaster: { light: "#de9356", dark: "#bd6f38", ink: NIGHT },
  northumbria: { light: "#e6d09e", dark: "#c3a971", ink: NIGHT },
  gwynedd: { light: "#b24a3c", dark: "#842d26", ink: PALE },
  warwick: { light: "#fae2a9", dark: "#e2c380", ink: NIGHT },
  essex: { light: "#719464", dark: "#4e6d46", ink: PALE },
  devon: { light: "#b36d49", dark: "#8d4d31", ink: PALE },
};

const lines = linesOf(ARRAKIS);
const shape = Object.fromEntries(REGIONS.map((r) => [r, outline(lines, ARRAKIS.regions[r])])) as Record<RegionId, Point[]>;
const coast = outline(lines, ARRAKIS.coast);

/** The outline of a region, for the screen to light up and to tap. */
export const regionPath = (r: RegionId) => pathOf(shape[r]);

// ------------------------------------------------------------- the land

/** The contour lines of a region: random hills, a little higher towards its middle. */
function land(r: RegionId): string {
  const i = REGIONS.indexOf(r);
  const rough = hills(175 + 20 * (i % 3), 40 + i);
  const [xs, ys] = [shape[r].map((p) => p[0]), shape[r].map((p) => p[1])];
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  const height = (x: number, y: number) => rough(x, y) * 13 + distance([x, y], shape[r]) / 16;
  const d = contours(height, box, 8).map((l) => flowing(l.points)).join("");
  return `<g clip-path="url(#in-${r})"><path d="${regionPath(r)}" fill="url(#ground-${r})"/><path d="${d}" fill="none" stroke="${NIGHT}" stroke-width="1.5" opacity=".3"/></g>`;
}

/** Waves of open sand that follow the coast and die out in the dark. */
function desert(): string {
  const [w, h] = ARRAKIS.size;
  const rough = hills(230, 7);
  const away = (x: number, y: number) => (inside([x, y], coast) ? 0 : distance([x, y], coast) / 15 + rough(x, y) * 1.6);
  const byLevel = new Map<number, string>();
  for (const { level, points } of contours(away, [-20, -20, w + 20, h + 20], 10)) if (level > 0) byLevel.set(level, (byLevel.get(level) ?? "") + flowing(points));
  const waves = [...byLevel].map(([level, d]) => `<path d="${d}" opacity="${Math.max(0.14, 0.8 - level * 0.035).toFixed(2)}"/>`).join("");
  return `<rect width="${w}" height="${h}" fill="${NIGHT}"/><g fill="none" stroke="${SAND}" stroke-width="1.8">${waves}</g>`;
}

const LETTERS = (size: number, color: string) => `text-anchor="middle" font-family="'Josefin Sans', sans-serif" font-weight="600" font-size="${size}" fill="${color}"`;

/** The ship of the invaders, in the dark beside the land, with a place for each unstable region. */
function ship(theme: Theme, n: number): string {
  const slots = [-36, 0, 36]
    .map((x, i) => `<circle cx="${x}" r="13" fill="${i < n ? PALE : NIGHT}" stroke="${PALE}" stroke-width="2"/>${i < n ? `<path d="M${x - 6} -6l12 12m0 -12l-12 12" stroke="${NIGHT}" stroke-width="3.5"/>` : ""}`)
    .join("");
  return `<g transform="translate(884 1176)"><path d="M-94 0Q-84 -33 0 -36Q84 -33 94 0Q84 33 0 36Q-84 33 -94 0Z" fill="${NIGHT}" stroke="${NIGHT}" stroke-width="14"/><path d="M-94 0Q-84 -33 0 -36Q84 -33 94 0Q84 33 0 36Q-84 33 -94 0Z" fill="#33424e" stroke="${PALE}" stroke-width="2.4"/>${slots}<text y="66" ${LETTERS(22, PALE)} stroke="${NIGHT}" stroke-width="8" stroke-linejoin="round" paint-order="stroke">${theme.invader}</text></g>`;
}

// ------------------------------------------------------------- the pieces

/** Each faction has a shape as well as a colour: a drop of water, a square of iron, a shield. */
const PIECE: Record<Faction, string> = {
  scottish: "M0 -19C8 -8 14 -1 14 6A14 13 0 0 1 -14 6C-14 -1 -8 -8 0 -19Z",
  welsh: "M-14 -14H14V14H-14Z",
  english: "M-14 -15H14V2Q12 13 0 19Q-12 13 -14 2Z",
};

const piece = (theme: Theme, f: Faction, x: number, y: number, n: number, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="${PIECE[f]}" transform="translate(0 3)" fill="${NIGHT}" opacity=".55" stroke="${NIGHT}" stroke-width="5" stroke-linejoin="round"/><path d="${PIECE[f]}" fill="${theme.factions[f].color}" stroke="${PALE}" stroke-width="3" stroke-linejoin="round"/><text y="${f === "scottish" ? 13 : 9}" ${LETTERS(22, theme.factions[f].ink)}>${n}</text></g>`;

function pieces(theme: Theme, s: GameState): string {
  return REGIONS.map((r) => {
    const { followers } = ARRAKIS.spots[r];
    const { followers: count, result } = s.regions[r];
    if (result) {
      const color = result === "unstable" ? NIGHT : theme.factions[result].color;
      const sign = result === "unstable" ? `<path d="M-11 -11L11 11M11 -11L-11 11" stroke="${PALE}" stroke-width="5"/>` : `<path d="${PIECE[result]}" fill="${PALE}" transform="scale(.8)"/>`;
      return `<g transform="translate(${followers[0]} ${followers[1]})"><circle r="29" cy="3" fill="${NIGHT}" opacity=".5"/><circle r="28" fill="${color}" stroke="${PALE}" stroke-width="3"/>${sign}</g>`;
    }
    const here = FACTIONS.filter((f) => count[f]);
    return here.map((f, i) => piece(theme, f, followers[0] + (i - (here.length - 1) / 2) * 54, followers[1], count[f], 1.25)).join("");
  }).join("");
}

// ------------------------------------------------------------- the board

// The land never changes, so it is drawn once.
let ground = "";
const drawGround = () => {
  const gradients = REGIONS.map((r) => `<linearGradient id="ground-${r}" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="${GROUND[r].light}"/><stop offset="1" stop-color="${GROUND[r].dark}"/></linearGradient><clipPath id="in-${r}"><path d="${regionPath(r)}"/></clipPath>`).join("");
  const borders = Object.entries(ARRAKIS.lines)
    .filter(([, l]) => !l.coast)
    .map(([name]) => pathOf(lines[name], false))
    .join("");
  const edge = pathOf(coast);
  return `<defs>${gradients}</defs>${desert()}<path d="${edge}" fill="${PALE}" stroke="${PALE}" stroke-width="19" stroke-linejoin="round"/><path d="${edge}" fill="${NIGHT}" stroke="${NIGHT}" stroke-width="11" stroke-linejoin="round"/>${REGIONS.map(land).join("")}<path d="${borders}" fill="none" stroke="${NIGHT}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>`;
};

export function drawBoard(theme: Theme, s?: GameState): string {
  const [w, h] = ARRAKIS.size;
  const now = s && !s.result ? contested(s) : null;
  const names = REGIONS.map((r) => {
    const [x, y] = ARRAKIS.spots[r].name;
    return `<text x="${x}" y="${y + 12}" ${LETTERS(37, GROUND[r].ink)}>${theme.regions[r]}</text>`;
  }).join("");
  ground ||= drawGround();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<title>${theme.title}: the map</title>
${ground}
${now ? `<path d="${regionPath(now)}" fill="none" stroke="${PALE}" stroke-width="7" stroke-linejoin="round"/>` : ""}
${names}${ship(theme, s ? unstable(s) : 0)}${s ? pieces(theme, s) : ""}
</svg>`;
}
