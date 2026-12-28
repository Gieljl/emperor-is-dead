// The board as an SVG drawing: the desert, the eight regions and, when a game
// is given, its pieces. All of it is our own drawing.

import { FACTIONS, Faction, REGIONS, RegionId } from "../engine/data";
import { GameState, contested, unstable } from "../engine/engine";
import { makeRng } from "../engine/rng";
import { Theme } from "../themes/theme";
import { ARRAKIS } from "./arrakis";
import { Point, distance, inside, linesOf, outline, pathOf } from "./geometry";

const INK = "#3a2114";
const PALE = "#f7e8c4";

/** The ground of each region, and what lies on it. */
const GROUND: Record<RegionId, { fill: string; land: ("mesa" | "dune" | "sietch" | "dome" | "tower")[] }> = {
  moray: { fill: "#b98a68", land: ["sietch", "mesa", "mesa"] },
  strathclyde: { fill: "#ecca86", land: ["dune"] },
  lancaster: { fill: "#d99a55", land: ["dune", "dune", "mesa"] },
  northumbria: { fill: "#cdb27c", land: ["mesa", "dune"] },
  gwynedd: { fill: "#c07a58", land: ["tower", "mesa", "tower"] },
  warwick: { fill: "#f0d7a0", land: ["dune"] },
  essex: { fill: "#a9a67c", land: ["dome", "mesa", "dome"] },
  devon: { fill: "#a86a48", land: ["mesa"] },
};

const lines = linesOf(ARRAKIS);
const shape = Object.fromEntries(REGIONS.map((r) => [r, outline(lines, ARRAKIS.regions[r])])) as Record<RegionId, Point[]>;
const coast = outline(lines, ["tabrCoast", "flatCoastE", "windCoast", "arrakeenCoast", "wallCoast", "carthagCoast", "haggaCoast", "flatCoastW"]);

/** The outline of a region, for the screen to light up and to tap. */
export const regionPath = (r: RegionId) => pathOf(shape[r]);

// ------------------------------------------------------------- the land

/** Woodcuts: a lit left side, a dark right side, no outline. (0, 0) is the middle of the foot. */
const LAND = {
  mesa: `<path d="M-19 0L-14 -13L-9 -15L-7 -21L3 -22L6 -14L12 -12L18 0Z" fill="${INK}" opacity=".32"/><path d="M-2 0L1 -9L3 -22L6 -14L12 -12L18 0Z" fill="${INK}" opacity=".6"/><path d="M-13 -3L-10 -11M-7 -4L-5 -16" stroke="${INK}" stroke-width="1.2" opacity=".5"/>`,
  dune: `<path d="M-20 0Q-8 -11 4 -9Q11 -7 20 0Q9 -4 3 -3Q-2 -5 4 -9Q-8 -8 -20 0Z" fill="${INK}" opacity=".36"/>`,
  sietch: `<path d="M-24 0L-19 -17L-11 -22L-5 -33L7 -31L13 -19L20 -15L25 0Z" fill="${INK}" opacity=".4"/><path d="M2 0L5 -14L7 -31L13 -19L20 -15L25 0Z" fill="${INK}" opacity=".62"/><path d="M-9 0V-8Q-5 -14 -1 -8V0Z" fill="${INK}"/><circle cx="-5" cy="-19" r="1.6" fill="${PALE}"/><circle cx="1" cy="-24" r="1.6" fill="${PALE}"/><circle cx="-12" cy="-11" r="1.6" fill="${PALE}"/>`,
  dome: `<path d="M-24 0V-9H-16Q-14 -25 0 -27Q14 -25 16 -9H24V0Z" fill="${INK}" opacity=".45"/><path d="M0 0V-27Q14 -25 16 -9H24V0Z" fill="${INK}" opacity=".6"/><path d="M0 -27V-36" stroke="${INK}" stroke-width="2"/><path d="M-4 0V-6Q0 -11 4 -6V0Z" fill="${PALE}"/>`,
  tower: `<path d="M-22 0V-14L-15 -18V-31L-8 -35V-10H-3V-41L4 -46L10 -40V-19H16V-26L22 -22V0Z" fill="${INK}" opacity=".5"/><path d="M4 0V-46L10 -40V-19H16V-26L22 -22V0Z" fill="${INK}" opacity=".6"/><path d="M-19 -8H-12M-13 -24H-10M0 -32V-24M13 -10H19" stroke="${PALE}" stroke-width="1.6"/>`,
} as const;

/** Scatter the land of a region where it leaves the name and the followers free. */
function land(r: RegionId): string {
  const rng = makeRng(400 + REGIONS.indexOf(r));
  const { name, followers } = ARRAKIS.spots[r];
  const box = shape[r].reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [9999, 9999, 0, 0]);
  const put: Point[] = [];
  const out: { y: number; svg: string }[] = [];
  const kinds = GROUND[r].land;
  for (let i = 0; i < 900 && put.length < 16; i++) {
    const p: Point = [box[0] + rng() * (box[2] - box[0]), box[1] + rng() * (box[3] - box[1])];
    const kind = put.length < kinds.length ? kinds[put.length] : kinds.filter((k) => k === "mesa" || k === "dune")[Math.floor(rng() * 2) % kinds.filter((k) => k === "mesa" || k === "dune").length];
    const middle: Point = [p[0], p[1] - 10];
    if (!inside(p, shape[r]) || !inside(middle, shape[r]) || distance(middle, shape[r]) < 27) continue;
    if (Math.abs(p[0] - name[0]) < 125 && Math.abs(middle[1] - name[1]) < 38) continue;
    if (Math.abs(p[0] - followers[0]) < 112 && Math.abs(middle[1] - followers[1]) < 45) continue;
    if (put.some((q) => Math.hypot((p[0] - q[0]) * 0.8, p[1] - q[1]) < 36)) continue;
    put.push(p);
    out.push({ y: p[1], svg: `<g transform="translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) scale(${(0.85 + rng() * 0.25).toFixed(2)})">${LAND[kind]}</g>` });
  }
  return out.sort((a, b) => a.y - b.y).map((o) => o.svg).join("");
}

/** Long wind lines in the open sand round the rock, and the worm that lives there. */
function desert(): string {
  const [w, h] = ARRAKIS.size;
  const rng = makeRng(8);
  let waves = "";
  for (let y = 14; y < h; y += 17) {
    let d = `M-10 ${y}`;
    for (let x = 0; x <= w + 40; x += 40) d += `Q${x - 20} ${(y - 5 + rng() * 10).toFixed(1)} ${x} ${(y + Math.sin(x / 90 + y / 70) * 7).toFixed(1)}`;
    waves += `<path d="${d}"/>`;
  }
  // The coast drawn ever wider, dark and light in turn: sand banked up against the rock.
  const land = pathOf(coast);
  const banks = [84, 80, 56, 53, 32, 29.5].map((n, i) => `<path d="${land}" fill="none" stroke="${i % 2 ? "#d9914a" : "#a65a27"}" stroke-width="${n}" stroke-linejoin="round"/>`).join("");
  return `<rect width="${w}" height="${h}" fill="#d08540"/><g fill="none" stroke="#a65a27" stroke-width="1.6" opacity=".55">${waves}</g>${banks}`;
}

const WORM = `<g transform="translate(108 1168)">
  <path d="M-62 48Q-46 16 0 14Q50 18 66 48Q30 36 0 38Q-34 36 -62 48Z" fill="#a65a27"/>
  <path d="M-34 40C-42 -14 -30 -62 14 -70C46 -74 62 -52 58 -32L30 -22C22 -30 12 -26 10 -8C8 8 12 26 18 40Z" fill="#7a4326"/>
  <path d="M10 -8C8 8 12 26 18 40H-2C-8 12 -8 -30 14 -44C28 -50 34 -34 30 -22C22 -30 12 -26 10 -8Z" fill="${INK}" opacity=".5"/>
  <path d="M-35 20Q-14 12 11 18M-37 0Q-16 -8 9 -2M-33 -22Q-16 -28 9 -18M-22 -44Q-6 -44 9 -34M-4 -62Q8 -56 16 -42M20 -70Q28 -60 28 -46" fill="none" stroke="${INK}" stroke-width="2" opacity=".7"/>
  <ellipse cx="45" cy="-29" rx="10" ry="17" transform="rotate(62 45 -29)" fill="${INK}"/>
  <path d="M33 -30L38 -25M39 -36L42 -28M47 -36L47 -29M54 -33L51 -28M36 -23L41 -24M45 -20L46 -25M53 -24L50 -26" stroke="${PALE}" stroke-width="2"/>
</g>`;

/** The ship of the invaders, above the map, with a place for each unstable region. */
function ship(theme: Theme, n: number): string {
  const slots = [0, 1, 2]
    .map((i) => `<circle cx="${-36 + i * 36}" cy="0" r="13" fill="${i < n ? INK : "#e9d3a0"}" stroke="${INK}" stroke-width="2"/>${i < n ? `<path d="M${-42 + i * 36} -6l12 12m0 -12l-12 12" stroke="${PALE}" stroke-width="3"/>` : ""}`)
    .join("");
  return `<g transform="translate(886 118)"><path d="M-92 0Q-84 -34 0 -38Q84 -34 92 0Q84 34 0 38Q-84 34 -92 0Z" fill="#6d5a4b"/><path d="M-92 0Q-84 34 0 38Q84 34 92 0Q60 16 0 17Q-60 16 -92 0Z" fill="${INK}" opacity=".55"/>${slots}<text y="64" ${LETTERS(20)}>${theme.invader}</text></g>`;
}

const LETTERS = (size: number, color = INK) => `text-anchor="middle" font-family="Federo, serif" font-size="${size}" fill="${color}"`;

// ------------------------------------------------------------- the pieces

/** Each faction has a shape as well as a colour: a drop of water, a square of iron, a shield. */
const PIECE: Record<Faction, string> = {
  scottish: "M0 -19C8 -8 14 -1 14 6A14 13 0 0 1 -14 6C-14 -1 -8 -8 0 -19Z",
  welsh: "M-14 -14H14V14H-14Z",
  english: "M-14 -15H14V2Q12 13 0 19Q-12 13 -14 2Z",
};

const piece = (theme: Theme, f: Faction, x: number, y: number, n: number, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})"><path d="${PIECE[f]}" transform="translate(0 3)" fill="${INK}" opacity=".55" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="${PIECE[f]}" fill="${theme.factions[f].color}" stroke="${PALE}" stroke-width="3" stroke-linejoin="round"/><text y="${f === "scottish" ? 12 : 8}" ${LETTERS(22, theme.factions[f].ink)}>${n}</text></g>`;

function pieces(theme: Theme, s: GameState): string {
  return REGIONS.map((r) => {
    const { followers } = ARRAKIS.spots[r];
    const { followers: count, result } = s.regions[r];
    if (result) {
      const color = result === "unstable" ? INK : theme.factions[result].color;
      const sign = result === "unstable" ? `<path d="M-11 -11L11 11M11 -11L-11 11" stroke="${PALE}" stroke-width="5"/>` : `<path d="${PIECE[result]}" fill="${PALE}" transform="scale(.8)"/>`;
      return `<g transform="translate(${followers[0]} ${followers[1]})"><circle r="29" cy="3" fill="${INK}" opacity=".5"/><circle r="28" fill="${color}" stroke="${PALE}" stroke-width="3"/>${sign}</g>`;
    }
    const here = FACTIONS.filter((f) => count[f]);
    return here.map((f, i) => piece(theme, f, followers[0] + (i - (here.length - 1) / 2) * 54, followers[1], count[f], 1.25)).join("");
  }).join("");
}

// ------------------------------------------------------------- the board

export function drawBoard(theme: Theme, s?: GameState): string {
  const [w, h] = ARRAKIS.size;
  const now = s && !s.result ? contested(s) : null;
  const regions = REGIONS.map((r) => `<path d="${regionPath(r)}" fill="${GROUND[r].fill}"/>`).join("");
  const inner = Object.entries(ARRAKIS.lines)
    .filter(([, l]) => !l.coast)
    .map(([name]) => pathOf(lines[name], false))
    .join("");
  const names = REGIONS.map((r) => {
    const [x, y] = ARRAKIS.spots[r].name;
    return `<text x="${x}" y="${y + 10}" ${LETTERS(33)} stroke="${GROUND[r].fill}" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${theme.regions[r]}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<title>${theme.title}: the map</title>
${desert()}${WORM}
<path d="${pathOf(coast)}" transform="translate(0 9)" fill="${INK}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>
${regions}
${REGIONS.map(land).join("")}
<path d="${inner}" fill="none" stroke="${PALE}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>
<path d="${inner}" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
<path d="${pathOf(coast)}" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
${now ? `<path d="${regionPath(now)}" fill="none" stroke="${PALE}" stroke-width="9" stroke-linejoin="round"/><path d="${regionPath(now)}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` : ""}
${names}${ship(theme, s ? unstable(s) : 0)}${s ? pieces(theme, s) : ""}
</svg>`;
}
