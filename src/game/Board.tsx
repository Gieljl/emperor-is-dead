import * as React from "react";
import { createPortal } from "react-dom";
import { FACTIONS, Faction, HOME, REGIONS, RegionId } from "./engine/data";
import { GameState, contested, unstable } from "./engine/engine";
import { ARRAKIS } from "./map/arrakis";
import { GROUND, LANDING, NIGHT, PALE, PIECE, groundMarkup, regionPath, shapeOf } from "./map/draw";
import { STEP } from "./map/places";
import { Block, SLANT } from "./pieces";
import { Scene, between, laidOut, moved } from "./play/scene";
import { Pick, samePick } from "./play/picks";
import { still } from "./settings";
import { Theme } from "./themes/theme";
import { ZoomTo } from "./ZoomPan";

/** Beside the map, left and right, lie the cards of the power struggles: this much room for them. */
const BESIDE = 205;
/** They stand this far from the map, which leaves clear room between them and the edge of the screen. */
const CARDS_OUT = 88;
/** Above the map is open sand: room for the line of the supply in the corner of the view, and for the news of a move. */
const ABOVE = 120;
/** Under the map the table is bare: a card taken up rises over it, and not over the land. */
const BELOW = 130;
/** The width of the whole board, map and cards, to its height. */
export const BOARD_ASPECT = (ARRAKIS.size[0] + 2 * BESIDE) / (ARRAKIS.size[1] + ABOVE + BELOW);
/** How long a card is shown on the map before its follower goes to the court. Tests set it to 0. */
export const tempo = { card: 1200 };
/** Beside a region that is near: the table as far as a screen may show it round the board. */
const FAR = 4000;
/** A region that can be chosen has come up off the board: its shadow falls this far beside it. */
const SHADE = [10, 16];
/** After this long a follower that flew over the map is back in it, whatever happened to its flight. */
const LANDED = 1600;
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
}

/**
 * The map with everything on it. What can be chosen has come up off the board and the rest is dark;
 * a dashed edge can be chosen, a solid one is chosen. A follower is tapped itself, or its region
 * first: that brings the region near, and a tap beside it puts the map back.
 */
export function Board({ theme, state, choices, chosen, onPick, seat, back }: Props) {
  const [w, h] = ARRAKIS.size;
  // The land is a large drawing that never changes: React leaves it alone.
  const ground = React.useMemo(() => ({ __html: groundMarkup() }), []);
  const can = (p: Pick) => choices.some((c) => samePick(c, p));
  const is = (p: Pick) => chosen.some((c) => samePick(c, p));
  const press = (p: Pick, first?: () => void) => ({
    role: "button",
    tabIndex: 0,
    onClick: () => (first?.(), onPick(p)),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), first?.(), onPick(p)),
  });

  const zoom = React.useContext(ZoomTo);
  /** The region that was brought near to choose a follower in. */
  const [near, setNear] = React.useState<RegionId | null>(null);
  const pieceAsked = choices.some((c) => c.k === "piece");
  const holds = (r: RegionId) => choices.some((c) => c.k === "piece" && c.region === r);
  const release = () => {
    zoom?.back();
    setNear(null);
  };
  // After a choice, and when nothing is asked, the whole map is back.
  const asking = `${choices.length}:${chosen.length}:${pieceAsked}`;
  React.useEffect(() => {
    if (near !== null) release();
  }, [asking]);

  /** The pieces a player tapped for the move in hand, the last first: of pieces that are alike, these are chosen and these move. */
  const tapped = React.useRef<number[]>([]);
  React.useEffect(() => {
    if (!choices.length && !chosen.length) tapped.current = [];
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
    // In the court it goes to the number of its faction, which counts it.
    const court = (f?: Faction): [number, number] => (f && at(find(`[data-court="${seat}"] [data-court-n="${f}"] svg`))) || at(find(`[data-court="${seat}"]`)) || [w / 2, h + 200];
    // The card being played lies under the map, with the followers it places on it, each in a place of its own.
    const card = () => at(find("[data-chosen] .face-picture")) ?? court();
    const hand = (f: Faction, nth: number) => {
      const lying = document.querySelectorAll(`[data-tray="${f}"]`);
      return at(lying[nth] ?? lying[0]) ?? (back ? court() : card());
    };
    // The followers of a region that was decided go back to the supply, in the corner of the view.
    const supply = () => at(find("[data-supply-tray]")) ?? court();
    // A follower taken back goes to the place on the card that it left.
    const lay = (f: Faction) => at(find(`[data-gone="${f}"]`)) ?? card();
    return [hand, back ? lay : court, supply] as const;
  };
  let shown = scene;
  if (scene.state !== state && coming.current !== state) {
    const mid = tempo.card > 0 && !still() ? between(scene.state, state) : null;
    coming.current = mid ? state : null;
    shown = moved(scene, mid ?? state, ...places(), tapped.current);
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

  /** How wide and high a region is, as parts of the board. */
  const roomOf = (r: RegionId): [number, number] => {
    const [xs, ys] = [shapeOf(r).map((p) => p[0]), shapeOf(r).map((p) => p[1])];
    return [(Math.max(...xs) - Math.min(...xs)) / (w + 2 * BESIDE), (Math.max(...ys) - Math.min(...ys)) / (h + ABOVE + BELOW)];
  };
  const bring = (r: RegionId) => {
    const lie = shown.pieces.filter((p) => p.region === r && can({ k: "piece", region: r, faction: p.faction }));
    const mid = (of: (p: (typeof lie)[number]) => number) => (Math.min(...lie.map(of)) + Math.max(...lie.map(of))) / 2;
    setNear(r);
    zoom?.to((mid((p) => p.x) + BESIDE) / (w + 2 * BESIDE), (mid((p) => p.y) + ABOVE) / (h + ABOVE + BELOW), STEP / (w + 2 * BESIDE), roomOf(r), () => setNear(null));
  };
  const asked = choices.length > 0;
  // Of followers that are alike in a region, the chosen one is the one that was tapped.
  const takenIds = new Set<number>();
  for (const c of chosen) {
    if (c.k !== "piece") continue;
    const alike = shown.pieces.filter((q) => q.region === c.region && q.faction === c.faction && !takenIds.has(q.id));
    const mine = tapped.current.map((id) => alike.find((q) => q.id === id)).find((q) => q) ?? alike[0];
    if (mine) takenIds.add(mine.id);
  }
  // A follower that was held up when it left goes to the court from where it hung.
  const held = React.useRef(takenIds);
  const wasHeld = held.current;
  React.useEffect(() => void (held.current = takenIds));
  // A follower on its way between the map and what stands beside it (the card, a court, the supply) is drawn
  // over everything, by the map's own measure: in the map itself it was out of sight under the card.
  const [host, setHost] = React.useState<Element | null>(null);
  React.useLayoutEffect(() => setHost(svg.current?.closest(".table") ?? null), []);
  const over = React.useRef<SVGSVGElement>(null);
  const [aloft, setAloft] = React.useState<{ scene: Scene; measure: string; held: Set<number>; left: number } | null>(null);
  const flies = (s: Scene) => [s.gone.filter((g) => g.to), s.pieces.filter((p) => p.from && !p.slid)] as const;
  React.useLayoutEffect(() => {
    const [map, top] = [svg.current?.getScreenCTM?.(), over.current?.getScreenCTM?.()];
    const [out, come] = flies(scene);
    if (!map || !top || still() || !(out.length + come.length)) return setAloft(null);
    const m = top.inverse().multiply(map);
    setAloft({ scene, measure: `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`, held: wasHeld, left: out.length + come.length });
    // Should an end not be told: the map takes them back by itself.
    const timer = setTimeout(() => setAloft(null), LANDED);
    return () => clearTimeout(timer);
  }, [scene]);
  const landed = () => setAloft((a) => (a && a.left > 1 ? { ...a, left: a.left - 1 } : null));
  const up1 = aloft?.scene === shown;
  const away = up1 ? ({ visibility: "hidden" } as const) : undefined;
  /** Up off the board: a region that can be chosen, or is. */
  const up = (r: RegionId) => can({ k: "region", region: r }) || is({ k: "region", region: r });

  const box = `${-BESIDE} ${-ABOVE} ${w + 2 * BESIDE} ${h + ABOVE + BELOW}`;
  return (
    <div className="board-box">
    {/* The land is a drawing of its own under the pieces: what moves on the map does not have it drawn again. */}
    <svg className="board-ground" viewBox={box} aria-hidden="true" dangerouslySetInnerHTML={ground} />
    <svg className="board" data-near={near ?? undefined} ref={svg} viewBox={box} role="img" aria-label="The map of Arrakis">
      <defs>
        {REGIONS.map((r) => (
          <clipPath key={r} id={`within-${r}`}>
            <path d={regionPath(r)} />
          </clipPath>
        ))}
        {/* All but a region: where its shadow falls. */}
        {REGIONS.map((r) => (
          <clipPath key={r} id={`beside-${r}`}>
            <path clipRule="evenodd" d={`M${-2 * BESIDE} ${-ABOVE - BESIDE}H${w + 2 * BESIDE}V${h + BELOW + BESIDE}H${-2 * BESIDE}Z${regionPath(r)}`} />
          </clipPath>
        ))}
      </defs>
      {/* A home has a line round it in the colour of its faction's pieces, with a pale edge as they have. */}
      {FACTIONS.map((f) => (
        <g key={f} className="edge-home" data-home={HOME[f]} clipPath={`url(#within-${HOME[f]})`}>
          {/* It lies inside the region's own edge, as the band of a choice does, so it goes dark with its land. Only the inner half of each line is seen. */}
          <path d={regionPath(HOME[f])} stroke={PALE} strokeWidth="36" />
          <path d={regionPath(HOME[f])} stroke={theme.factions[f].color} strokeWidth="29" />
          <path d={regionPath(HOME[f])} stroke={PALE} strokeWidth="14" />
          <path d={regionPath(HOME[f])} stroke={NIGHT} strokeWidth="8" />
        </g>
      ))}
      {/* The struggle that is now: a heavy pale line on a dark one, and its land lit. A home has a line in its faction's colour. */}
      {now && <path d={regionPath(now)} className="edge-now-under" />}
      {now && <path d={regionPath(now)} className="edge-now" />}
      {/* While a region is near, a tap beside it puts the whole map back. */}
      {near !== null && <rect x={-FAR} y={-FAR} width={w + 2 * FAR} height={h + 2 * FAR} className="away" data-away onClick={release} />}
      {REGIONS.filter(up).map((r) => (
        <g key={r} clipPath={`url(#beside-${r})`}>
          <path d={regionPath(r)} className="edge-shade" transform={`translate(${SHADE})`} />
        </g>
      ))}
      {REGIONS.map((r) => {
        const pick: Pick = { k: "region", region: r };
        const [x, y] = ARRAKIS.spots[r].name;
        const lit = pieceAsked ? holds(r) : up(r);
        return (
          <g key={r}>
            {asked && !lit && <path d={regionPath(r)} className="edge-rest" />}
            {/* The band lies inside the region's own edge, so two regions side by side each keep theirs. */}
            {is(pick) && (
              <g clipPath={`url(#within-${r})`}>
                <path d={regionPath(r)} className="edge-chosen" />
                <path d={regionPath(r)} className="edge-chosen-band" />
              </g>
            )}
            {can(pick) && (
              <g clipPath={`url(#within-${r})`}>
                <path d={regionPath(r)} className="edge-choice" data-region={r} aria-label={theme.regions[r]} {...press(pick)} />
                <path d={regionPath(r)} className="edge-dash" />
              </g>
            )}
            {pieceAsked && holds(r) && (near === r ? <path key="held" d={regionPath(r)} className="edge-held" data-held={r} /> : near === null && <path key="near" d={regionPath(r)} className="edge-near" data-near={r} aria-label={`${theme.regions[r]}, nearer`} {...press(pick)} onClick={() => bring(r)} onKeyDown={(e) => e.key === "Enter" && bring(r)} />)}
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
          <g style={g.to ? ({ "--dx": g.to[0] - g.x, "--dy": g.to[1] - g.y, ...away } as React.CSSProperties) : undefined}>
            <Fresh name={!g.to ? "piece-fade" : g.kind === "supply" ? "piece-store" : wasHeld.has(g.id) ? "piece-summon-held" : "piece-summon"}>
              <Block theme={theme} faction={g.faction} />
            </Fresh>
          </g>
        </g>
      ))}
      {shown.pieces.map((p, i) => {
        const taken = takenIds.has(p.id);
        const pick: Pick = { k: "piece", region: p.region, faction: p.faction };
        const open = can(pick);
        const name = `${theme.factions[p.faction].name} in ${theme.regions[p.region]}`;
        return (
          <g key={p.id} style={{ transform: `translate(${p.x}px, ${p.y}px)` }} className={open ? "piece piece-choice" : (pieceAsked || takenIds.size > 0) && !taken ? "piece piece-rest" : "piece"} data-piece={`${p.region}:${p.faction}`} data-id={p.id} aria-label={open ? name : undefined} {...(open ? press(pick, () => tapped.current.unshift(p.id)) : {})}>
            <g className={!p.from ? undefined : p.slid ? "piece-slide" : "piece-arrive"} style={p.from ? ({ "--dx": p.from[0] - p.x, "--dy": p.from[1] - p.y, ...(p.slid ? undefined : away) } as React.CSSProperties) : undefined}>
              {/* Room for a finger round the piece. */}
              <circle r={STEP / 2} fill="transparent" />
              {taken && <circle r={STEP / 2 + 1} cy="3" className="ring-chosen" />}
              {/* A follower that can be chosen has come up off the board: its shadow stays behind. */}
              {(open || taken) && <ellipse rx="18" ry="12" cx="9" cy="16" className="piece-shade" />}
              <g className={taken ? "piece-body piece-taken" : open ? "piece-body piece-up" : "piece-body"} style={open ? { animationDelay: `${-((i * 370) % 2600)}ms` } : undefined}>
                <g transform={`rotate(${p.turn})`}>
                  <Block theme={theme} faction={p.faction} />
                </g>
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
        const x = i < 4 ? -CARDS_OUT : w + CARDS_OUT;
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
            {open && <circle r="60" className="round-case" />}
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
    {host &&
      createPortal(
        <svg className="flights" ref={over} aria-hidden="true">
          {aloft && up1 && (
            <g transform={aloft.measure}>
              {flies(aloft.scene)[0].map((g) => (
                <g key={`gone-${g.id}`} style={{ transform: `translate(${g.x}px, ${g.y}px)`, "--dx": g.to![0] - g.x, "--dy": g.to![1] - g.y } as React.CSSProperties}>
                  <g className={g.kind === "supply" ? "piece-store" : aloft.held.has(g.id) ? "piece-summon-held" : back ? "piece-leave" : "piece-summon"} onAnimationEnd={landed}>
                    <Block theme={theme} faction={g.faction} />
                  </g>
                </g>
              ))}
              {flies(aloft.scene)[1].map((p) => (
                <g key={p.id} style={{ transform: `translate(${p.x}px, ${p.y}px)`, "--dx": p.from![0] - p.x, "--dy": p.from![1] - p.y } as React.CSSProperties}>
                  <g className="piece-arrive" onAnimationEnd={landed}>
                    <g transform={`rotate(${p.turn})`}>
                      <Block theme={theme} faction={p.faction} />
                    </g>
                  </g>
                </g>
              ))}
            </g>
          )}
        </svg>,
        host,
      )}
    </div>
  );
}

/** A part of the drawing that moves when it comes: how is settled once, so that drawing the map again does not stop it. */
function Fresh({ name, children }: { name: string | undefined; children: React.ReactNode }) {
  const [first] = React.useState(name);
  return <g className={first}>{children}</g>;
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
