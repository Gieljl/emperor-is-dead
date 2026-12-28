import { FACTIONS, Faction, HOME } from "./engine/data";
import { RegionResult } from "./engine/engine";
import { GROUND, NIGHT, PIECE } from "./map/draw";
import { Theme } from "./themes/theme";

/** A follower as a small sign: the shape and colour of its faction. */
export function PieceIcon({ theme, faction, size = 18 }: { theme: Theme; faction: Faction; size?: number }) {
  return (
    <svg className="piece-icon" width={size} height={size} viewBox="-20 -22 40 46" aria-hidden="true">
      <path d={PIECE[faction]} fill={theme.factions[faction].color} stroke="var(--pale)" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

/** How a power struggle ended: a disc in the colour of the faction that took the region, or a dark one with a cross for an unstable region. */
export function ResultDisc({ theme, result, size = 20 }: { theme: Theme; result: RegionResult; size?: number }) {
  return (
    <svg className="piece-icon" width={size} height={size} viewBox="-22 -22 44 44" aria-hidden="true">
      <circle r="19" fill={result === "unstable" ? "var(--night)" : theme.factions[result].color} stroke="var(--pale)" strokeWidth="3" />
      {result === "unstable" ? <path d="M-8 -8L8 8M8 -8L-8 8" stroke="var(--pale)" strokeWidth="4" /> : <path d={PIECE[result]} fill="var(--pale)" transform="scale(.55)" />}
    </svg>
  );
}

/** How large a piece is drawn, how thick the wood is, and how far its top is foreshortened. */
const SCALE = 1.2;
export const THICK = 9;
export const SLANT = 0.85;

/** A colour a part of the way to another: "#rrggbb" both. */
export function mix(a: string, b: string, part: number) {
  const of = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [of(a), of(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * part).toString(16).padStart(2, "0")).join("");
}

/** A follower of whatever faction, on a card that moves any of them: a six-sided block of bare wood. */
export type Wood = Faction | "any";
const SHAPE: Record<Wood, string> = { ...PIECE, any: "M0 -17L15 -8.5V8.5L0 17L-15 8.5V-8.5Z" };
const BARE = "#c9ab78";
const woodOf = (theme: Theme, wood: Wood) => (wood === "any" ? BARE : theme.factions[wood].color);

/**
 * The wood of the pieces and the ground of the cards, for every drawing on the page:
 * the side of a piece runs from light to dark, and a card of a faction has the ground of its home.
 */
export function Woods({ theme }: { theme: Theme }) {
  const side = (c: string) => [mix(c, "#000000", 0.2), mix(c, "#000000", 0.35), mix(c, "#000000", 0.65)];
  return (
    <svg width="0" height="0" className="woods" aria-hidden="true">
      <defs>
        {([...FACTIONS, "any"] as Wood[]).map((w) => (
          <linearGradient key={w} id={`wood-${w}`}>
            {side(woodOf(theme, w)).map((c, i) => (
              <stop key={i} offset={[0, 0.35, 1][i]} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        <linearGradient id="wood-none">
          <stop offset="0" stopColor="#5a6672" />
          <stop offset=".35" stopColor="#3a4651" />
          <stop offset="1" stopColor="#0d141a" />
        </linearGradient>
        {FACTIONS.map((f) => (
          <linearGradient key={f} id={`home-${f}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset=".1" stopColor={GROUND[HOME[f]].light} />
            <stop offset="1" stopColor={GROUND[HOME[f]].dark} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

/** The steps down the side of a piece: its shape drawn again a little lower, down to the table. */
const DOWN = [THICK, THICK * 0.8, THICK * 0.6, THICK * 0.4, THICK * 0.2];

/**
 * A follower: a block of wood in the shape and colour of its faction, seen a little
 * from above, so that its side shows and its top is foreshortened. A plain shape
 * below it is its shadow.
 */
export function Block({ theme, faction }: { theme: Theme; faction: Wood }) {
  const size = `scale(${SCALE} ${SCALE * SLANT})`;
  const top = `translate(0 ${-THICK / 2}) ${size}`;
  const color = woodOf(theme, faction);
  const d = SHAPE[faction];
  return (
    <>
      <path d={d} transform={`translate(4 ${THICK / 2 + 4}) ${size}`} fill="#0b1014" fillOpacity=".45" />
      {/* A dark line round the whole piece sets it off from ground of its own colour. */}
      <path d={d} transform={`translate(0 ${THICK / 2}) ${size}`} fill={NIGHT} stroke={NIGHT} strokeWidth="2.6" strokeLinejoin="round" />
      <path d={d} transform={top} fill={NIGHT} stroke={NIGHT} strokeWidth="2.6" strokeLinejoin="round" />
      {DOWN.map((y) => (
        <path key={y} d={d} transform={`translate(0 ${y - THICK / 2}) ${size}`} fill={`url(#wood-${faction})`} />
      ))}
      <path d={d} transform={top} fill={mix(color, "#ffffff", 0.12)} stroke={mix(color, "#ffffff", 0.5)} strokeWidth="1.4" strokeLinejoin="round" />
    </>
  );
}

/** A wooden piece off the map: on a card, on its way from the supply. */
export function WoodPiece({ theme, faction }: { theme: Theme; faction: Faction }) {
  return (
    <svg className="wood" viewBox="-28 -30 56 60" aria-hidden="true">
      <Block theme={theme} faction={faction} />
    </svg>
  );
}

/** Signs that work the screen: plain lines. */
export function Sign({ name }: { name: "plus" | "minus" | "whole" | "close" | "menu" | "prev" | "next" | "history" | "timeline" | "log" }) {
  const d = {
    plus: "M5 12H19M12 5V19",
    minus: "M5 12H19",
    whole: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
    close: "M6 6L18 18M18 6L6 18",
    menu: "M4 7H20M4 12H20M4 17H20",
    prev: "M15 5L8 12L15 19",
    next: "M9 5L16 12L9 19",
    // A clock that goes back; a line with the moment on it; lines of writing.
    history: "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 4.5V8H7.5M12 8V12L14.5 14",
    timeline: "M3 12H8M16 12H21M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
    log: "M5 6H19M5 10H19M5 14H19M5 18H13",
  }[name];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
