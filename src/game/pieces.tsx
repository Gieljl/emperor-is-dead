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
/** With `edge` a pale line stands round the whole piece, in its own shape: it is the chosen one. Drawn as a line and not as a CSS filter, which an iPhone does not draw on a piece in the map. */
export function Block({ theme, faction, edge }: { theme: Theme; faction: Wood; edge?: boolean }) {
  const size = `scale(${SCALE} ${SCALE * SLANT})`;
  const top = `translate(0 ${-THICK / 2}) ${size}`;
  const color = woodOf(theme, faction);
  const d = SHAPE[faction];
  return (
    <>
      <path d={d} transform={`translate(4 ${THICK / 2 + 4}) ${size}`} fill="#0b1014" fillOpacity=".45" />
      {edge && [THICK / 2, 0, -THICK / 2].map((y) => <path key={y} d={d} transform={`translate(0 ${y}) ${size}`} className="piece-edge" strokeLinejoin="round" />)}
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

/** What every sign is drawn with: plain lines on a grid of 24. */
const SIGNS = {
  plus: "M5 12H19M12 5V19",
  minus: "M5 12H19",
  whole: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
  close: "M6 6L18 18M18 6L6 18",
  menu: "M4 7H20M4 12H20M4 17H20",
  prev: "M15 5L8 12L15 19",
  next: "M9 5L16 12L9 19",
  back: "M10 6L4 12L10 18M4 12H20",
  // A clock that goes back; a line with the moment on it; lines of writing.
  history: "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 4.5V8H7.5M12 8V12L14.5 14",
  timeline: "M3 12H8M16 12H21M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  log: "M5 6H19M5 10H19M5 14H19M5 18H13",
  // Where the game is found: the homepage, the rulebook, Settings.
  home: "M4 11.5L12 4L20 11.5M6 10V20H18V10M10 20V14.5H14V20",
  book: "M12 6.5C10 5 7 4.5 4 5V18.5C7 18 10 18.5 12 20C14 18.5 17 18 20 18.5V5C17 4.5 14 5 12 6.5ZM12 6.5V20",
  gear: "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 5.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M12 2.5V5.5M12 18.5V21.5M2.5 12H5.5M18.5 12H21.5M5.3 5.3L7.4 7.4M16.6 16.6L18.7 18.7M5.3 18.7L7.4 16.6M16.6 7.4L18.7 5.3",
  // The ways to play: games that are going on (two cards), this device, online (the globe).
  games: "M4 8H13V20H4ZM8 8V4H20V16H13",
  device: "M8 3H16A1 1 0 0 1 17 4V20A1 1 0 0 1 16 21H8A1 1 0 0 1 7 20V4A1 1 0 0 1 8 3ZM11 18H13",
  online: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12H21M12 3C8.5 6 8.5 18 12 21M12 3C15.5 6 15.5 18 12 21",
  play: "M8 5L19 12L8 19Z",
  // The tutorial: a signpost.
  learn: "M12 21V4M12 5.5H18.5L20.5 8L18.5 10.5H12M12 12.5H5.5L3.5 15L5.5 17.5H12",
  person: "M12 4a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M5 20C5 16.5 8 14 12 14C16 14 19 16.5 19 20",
  computer: "M4 5H20V16H4ZM9 20H15M12 16V20",
  // In a game: the chat, a move taken back, giving up, another device, throwing the game away.
  chat: "M4 5H20V16H11L7 20V16H4Z",
  undo: "M8 5L4 9L8 13M4 9H14a5 5 0 0 1 0 10H9",
  flag: "M6 21V4M6 5H18L15 9L18 13H6",
  handover: "M12 15V4M8 8L12 4L16 8M5 12V20H19V12",
  bin: "M5 7H19M9 7V4H15V7M7 7L8 20H16L17 7M10 11V16M14 11V16",
  // Settings: notifications, the Home Screen, what moves.
  bell: "M6 17V11a6 6 0 0 1 12 0V17M4 17.5H20M10 21H14",
  install: "M5 5H19V19H5ZM12 9V15M9 12H15",
  // The theme: a world with its ring.
  world: "M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11M6.7 14.6C4.4 16.2 3.2 17.5 3.6 18.1C4.3 19.2 9 17.4 14 14.4C19 11.4 22.6 8 21.9 6.9C21.5 6.3 19.8 6.6 17.4 7.7",
  motion: "M3 8H12M3 12H9M3 16H12M17 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  link: "M10 14a4 4 0 0 0 5.7 0L19 10.7A4 4 0 0 0 13.3 5L12 6.3M14 10a4 4 0 0 0-5.7 0L5 13.3A4 4 0 0 0 10.7 19L12 17.7",
  pass: "M5 12H17M13 7L18 12L13 17M20 5V19",
  cards: "M6 4H18V20H6ZM9 8H15M9 12H15",
} as const;
export type SignName = keyof typeof SIGNS;
export const SIGN_NAMES = Object.keys(SIGNS) as SignName[];

/** Signs that work the screen: plain lines, each as thick as the next. */
export function Sign({ name, size = 20 }: { name: SignName; size?: 16 | 20 | 24 }) {
  return (
    <svg className="sign" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={40 / size} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={SIGNS[name]} />
    </svg>
  );
}
