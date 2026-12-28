import * as React from "react";
import { FACTIONS, Faction, REGIONS } from "./engine/data";
import { GameState, contested, unstable } from "./engine/engine";
import { ARRAKIS } from "./map/arrakis";
import { GROUND, LANDING, NIGHT, PALE, PIECE, groundMarkup, regionPath } from "./map/draw";
import { STEP } from "./map/places";
import { Block, SLANT } from "./pieces";
import { Scene, between, laidOut, moved } from "./play/scene";
import { Pick, samePick } from "./play/picks";
import { Theme } from "./themes/theme";

/** Beside the map, left and right, lie the cards of the power struggles: this much room for them. */
const BESIDE = 175;
/** Above the map lies the supply: this much room for it. */
const ABOVE = 260;
/** Under the map the table is bare: a card taken up rises over it, and not over the land. */
const BELOW = 130;
/** The width of the whole board, map and cards, to its height. */
export const BOARD_ASPECT = (ARRAKIS.size[0] + 2 * BESIDE) / (ARRAKIS.size[1] + ABOVE + BELOW);
/** How long a card is shown on the map before its follower goes to the court. Tests set it to 0. */
export const tempo = { card: 1200 };
/** A decided region's disc lies this far under its name. */
const UNDER = 76;

interface Props {
  theme: Theme;
  state: GameState;
  /** What can be tapped now: regions, or followers. */
  choices: Pick[];
  /** What was tapped for the move in hand. */
  chosen: Pick[];
  onPick: (pick: Pick) => void;
  /** Whose pieces are moving: who is playing a card, or made the last move. */
  seat: number;
  /** A step of the card in hand was taken back: its pieces go back where they came from. */
  back?: boolean;
  /** How many followers of a faction lie in the supply. */
  supply: (f: Faction) => number;
}

/** The map with everything on it. A dashed edge can be chosen, a solid one is chosen. */
export function Board({ theme, state, choices, chosen, onPick, seat, back, supply }: Props) {
  const [w, h] = ARRAKIS.size;
  // The land is a large drawing that never changes: React leaves it alone.
  const ground = React.useMemo(() => ({ __html: groundMarkup() }), []);
  const can = (p: Pick) => choices.some((c) => samePick(c, p));
  const is = (p: Pick) => chosen.some((c) => samePick(c, p));
  const press = (p: Pick) => ({
    role: "button",
    tabIndex: 0,
    onClick: () => onPick(p),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p)),
  });

  // The pieces as they lie, and which of them are on their way: see scene.ts.
  const svg = React.useRef<SVGSVGElement>(null);
  const [scene, setScene] = React.useState<Scene>(() => laidOut(state));
  /** The position to come, while the card of its move is shown first. */
  const coming = React.useRef<GameState | null>(null);
  const places = () => {
    /** The middle of something on the screen, on the map: where pieces come from and go to. */
    const at = (el: Element | null | undefined): [number, number] | null => {
      const box = el?.getBoundingClientRect();
      const ctm = svg.current?.getScreenCTM?.();
      if (!box?.width || !ctm) return null;
      const p = new DOMPoint(box.left + box.width / 2, box.top + box.height / 2).matrixTransform(ctm.inverse());
      return [p.x, p.y];
    };
    const find = (selector: string) => document.querySelector(selector);
    // A move that was made comes from its player's court, and a follower that is summoned goes there.
    const court = () => at(find(`[data-court="${seat}"]`)) ?? [w / 2, h + 200];
    // The card being played lies under the map, with the followers it places on it, each in a place of its own.
    const card = () => at(find("[data-chosen] .face-picture")) ?? court();
    const hand = (f: Faction, nth: number) => {
      const lying = document.querySelectorAll(`[data-tray="${f}"]`);
      return at(lying[nth] ?? lying[0]) ?? (back ? court() : card());
    };
    // The followers of a region that was decided go back to the tray above the map.
    const supply = () => at(find("[data-supply-tray]")) ?? court();
    return [hand, back ? card : court, supply] as const;
  };
  let shown = scene;
  if (scene.state !== state && coming.current !== state) {
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mid = tempo.card > 0 && !still ? between(scene.state, state) : null;
    coming.current = mid ? state : null;
    shown = moved(scene, mid ?? state, ...places());
    setScene(shown);
  }
  React.useEffect(() => {
    if (!coming.current) return;
    const timer = setTimeout(() => {
      const next = coming.current;
      coming.current = null;
      if (next) setScene((s) => moved(s, next, ...places()));
    }, tempo.card);
    return () => clearTimeout(timer);
  }, [scene]);
  // What lies on the map now: the position asked for, or the one shown before it.
  const view = shown.state;
  const now = view.result ? null : contested(view);
  // Only what changes after the first drawing moves: a game that is opened lies still.
  const begun = React.useRef(false);
  React.useEffect(() => void (begun.current = true), []);
  const was = React.useRef(view.order);
  const before = was.current;
  React.useEffect(() => void (was.current = view.order));
  const line = shown.pieces.find((p) => p.slid && p.from);

  return (
    <svg className="board" ref={svg} viewBox={`${-BESIDE} ${-ABOVE} ${w + 2 * BESIDE} ${h + ABOVE + BELOW}`} role="img" aria-label="The map of Arrakis">
      <g dangerouslySetInnerHTML={ground} />
      <SupplyTray theme={theme} count={supply} />
      {now && <path d={regionPath(now)} className="edge-now" />}
      {REGIONS.map((r) => {
        const pick: Pick = { k: "region", region: r };
        const [x, y] = ARRAKIS.spots[r].name;
        return (
          <g key={r}>
            {is(pick) && <path d={regionPath(r)} className="edge-chosen" />}
            {can(pick) && <path d={regionPath(r)} className="edge-choice" data-region={r} aria-label={theme.regions[r]} {...press(pick)} />}
            <text x={x} y={y + 12} className="region-name" data-name={r} fill={GROUND[r].ink}>
              {theme.regions[r]}
            </text>
          </g>
        );
      })}
      {REGIONS.map((r) => {
        const result = view.regions[r].result;
        const [x, y0] = ARRAKIS.spots[r].name;
        return (
          result && (
            <g key={r} transform={`translate(${x} ${y0 + UNDER})`} className="disc" data-disc={r}>
              <Fresh name={begun.current ? "disc-drop" : undefined}>
                <Disc theme={theme} result={result} />
              </Fresh>
            </g>
          )
        );
      })}
      {line && <line key={line.id} className="swap-line" x1={line.from![0]} y1={line.from![1]} x2={line.x} y2={line.y} />}
      {shown.gone.map((g) => (
        <g key={`gone-${g.id}`} className="piece" style={{ transform: `translate(${g.x}px, ${g.y}px)` }}>
          <g className={!g.to ? "piece-fade" : g.kind === "supply" ? "piece-store" : "piece-summon"} style={g.to ? ({ "--dx": g.to[0] - g.x, "--dy": g.to[1] - g.y } as React.CSSProperties) : undefined}>
            <Block theme={theme} faction={g.faction} />
          </g>
        </g>
      ))}
      {shown.pieces.map((p) => {
        const pick: Pick = { k: "piece", region: p.region, faction: p.faction };
        const open = can(pick);
        const name = `${theme.factions[p.faction].name} in ${theme.regions[p.region]}`;
        return (
          <g key={p.id} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} className={open ? "piece piece-choice" : "piece"} data-piece={`${p.region}:${p.faction}`} aria-label={open ? name : undefined} {...(open ? press(pick) : {})}>
            <g className={!p.from ? undefined : p.slid ? "piece-slide" : "piece-arrive"} style={p.from ? ({ "--dx": p.from[0] - p.x, "--dy": p.from[1] - p.y } as React.CSSProperties) : undefined}>
              {/* Room for a finger round the piece. */}
              <circle r={STEP / 2} fill="transparent" />
              {(open || is(pick)) && <circle r={STEP / 2 - 1} cy="3" className={is(pick) ? "ring-chosen" : "ring-choice"} />}
              <g transform={`rotate(${p.turn})`}>
                <Block theme={theme} faction={p.faction} />
              </g>
              <title>{name}</title>
            </g>
          </g>
        );
      })}
      <Landing theme={theme} n={unstable(view)} />
      {view.order.map((r, i) => {
        // The round cards of the struggles, in their order: four down the left of the map, four down the right.
        const pick: Pick = { k: "region", region: r };
        const result = view.regions[r].result;
        const open = can(pick);
        const from = before.indexOf(r);
        const x = i < 4 ? -BESIDE / 2 : w + BESIDE / 2;
        const y = 120 + (i % 4) * 268;
        const words = theme.regions[r].split(" ");
        const lines = words.length > 2 ? [words.slice(0, -1).join(" "), words.at(-1)!] : words;
        const said = `Struggle ${i + 1}: ${theme.regions[r]}${result ? `, ${result === "unstable" ? "unstable" : theme.factions[result].name}` : ""}${view.negotiated.includes(r) ? ", marked" : ""}`;
        return (
          <g key={r} style={{ transform: `translate(${x}px, ${y}px) scale(1.2)` }} className={open ? "round round-choice" : "round"} data-order={r} data-at={i + 1} aria-label={said} {...(open ? press(pick) : {})}>
            <title>{said}</title>
            {/* A card that changes places comes off the board: one passes over, the other under. */}
            <Fresh key={i} name={from < 0 || from === i ? undefined : from < i ? "round-over" : "round-under"}>
            <circle r="50" cx="3" cy="5" fill="#0b1014" fillOpacity=".45" />
            <circle r="50" fill={GROUND[r].light} stroke={PALE} strokeWidth="5" opacity={result ? 0.45 : 1} />
            {r === now && <circle r="60" className="round-now" />}
            {open && <circle r="60" className="round-open" />}
            {is(pick) && <circle r="60" className="round-chosen" />}
            {result ? (
              <g transform="scale(.9)">
                <Disc theme={theme} result={result} />
              </g>
            ) : (
              <text y="19" className="round-number" fill={NIGHT}>
                {i + 1}
              </text>
            )}
            {!result && view.negotiated.includes(r) && (
              <Fresh name={begun.current ? "mark-drop" : undefined}>
                <circle cx="37" cy="-37" r="12" fill={NIGHT} stroke={PALE} strokeWidth="4" />
              </Fresh>
            )}
            {lines.map((line, k) => (
              <text key={k} y={86 + k * 26} className="round-name">
                {line}
              </text>
            ))}
            </Fresh>
          </g>
        );
      })}
    </svg>
  );
}

/** A part of the drawing that moves when it comes: how is settled once, so that drawing the map again does not stop it. */
function Fresh({ name, children }: { name: string | undefined; children: React.ReactNode }) {
  const [first] = React.useState(name);
  return <g className={first}>{children}</g>;
}

/** In the supply the followers of a faction lie in rows of six, a next row once one is full: the tray is about as wide as the map. */
const ROW = 6;
/** From one follower to the next in a row, and from row to row: a clear gap between two pieces. */
const LIE = 52;
const ROWS_APART = 50;
/** Between the followers and the edge of their part of the tray, which is as much as lies between two of them and more. */
const INSIDE = 30;
/** Half a piece, to the side and up and down. */
const HALF = 20;

/**
 * The supply: a tray above the map with the followers no region and no court has, each faction in its own part.
 * Those a card places are taken from here, the last one first.
 */
function SupplyTray({ theme, count }: { theme: Theme; count: (f: Faction) => number }) {
  const [w] = ARRAKIS.size;
  const part = (ROW - 1) * LIE + 2 * (HALF + INSIDE);
  const [wide, high] = [part * FACTIONS.length, 2 * ROWS_APART + 2 * (HALF + INSIDE)];
  const [left, top] = [(w - wide) / 2, -ABOVE + 40];
  return (
    <g aria-label="The supply" data-supply-tray>
      <text x={left + 6} y={top - 12} className="tray-name">
        Supply
      </text>
      <rect x={left + 3} y={top + 5} width={wide} height={high} rx="16" fill="#0b1014" fillOpacity=".45" />
      <rect x={left} y={top} width={wide} height={high} rx="16" fill="#212e3a" stroke={PALE} strokeWidth="2.4" />
      {FACTIONS.map((f, i) => {
        const n = Math.max(0, count(f));
        const rows = Math.max(1, Math.ceil(n / ROW));
        /** Where the kth follower lies: the rows stand in the middle of the tray. */
        const place = (k: number) => [left + part * i + (part - (ROW - 1) * LIE) / 2 + (k % ROW) * LIE, top + high / 2 + (Math.floor(k / ROW) - (rows - 1) / 2) * ROWS_APART];
        return (
          <g key={f} role="img" aria-label={`${n} ${theme.factions[f].name}`} data-supply={f} data-n={n}>
            {i > 0 && <path d={`M${left + part * i} ${top + 16}V${top + high - 16}`} stroke={PALE} strokeWidth="2" opacity=".25" />}
            {Array.from({ length: n }, (_, k) => (
              <g key={k} transform={`translate(${place(k).join(" ")})`}>
                <Block theme={theme} faction={f} />
              </g>
            ))}
            {/* Where the last one was taken from: a follower on its way to a card starts here. */}
            <circle cx={place(n % (3 * ROW))[0]} cy={place(n % (3 * ROW))[1]} r="18" fill="none" data-supply-from={f} />
          </g>
        );
      })}
    </g>
  );
}

/** The disc on a decided region: a wooden counter with the sign of the faction that holds it, or a cross. */
function Disc({ theme, result }: { theme: Theme; result: Faction | "unstable" }) {
  const [r, thick] = [36, 8];
  const wood = result === "unstable" ? "none" : result;
  return (
    <>
      <ellipse cx="4" cy={thick / 2 + 5} rx={r} ry={r * SLANT} fill="#0b1014" fillOpacity=".4" />
      <path d={`M${-r} ${-thick / 2}V${thick / 2}A${r} ${r * SLANT} 0 0 0 ${r} ${thick / 2}V${-thick / 2}Z`} fill={`url(#wood-${wood})`} />
      <g transform={`translate(0 ${-thick / 2}) scale(1 ${SLANT})`}>
        <circle r={r} fill={result === "unstable" ? "#2c3944" : theme.factions[result].color} stroke={PALE} strokeWidth="4" />
        {result === "unstable" ? <path d="M-14 -14L14 14M14 -14L-14 14" stroke={PALE} strokeWidth="6" /> : <path d={PIECE[result]} fill={PALE} />}
      </g>
    </>
  );
}

/**
 * Where the invaders wait: a bare rock in the sand beside the land, with a place for each region
 * that may fall unstable. Each one lays its dark counter there; at the third they invade.
 */
function Landing({ theme, n }: { theme: Theme; n: number }) {
  const [, [x, y]] = LANDING;
  return (
    <g data-landing={n} aria-label={`${theme.invader}: ${n} of ${LANDING.length} regions unstable`}>
      {LANDING.map(([cx, cy], i) => (
        <g key={i} transform={`translate(${cx} ${cy})`}>
          {i < n ? (
            <g transform="scale(.8)">
              <Disc theme={theme} result="unstable" />
            </g>
          ) : (
            <ellipse rx="27" ry={27 * SLANT} className="landing-free" />
          )}
        </g>
      ))}
      <text x={x} y={y + 78} className="round-name">
        {theme.invader}
      </text>
    </g>
  );
}
