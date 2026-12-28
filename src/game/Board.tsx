import * as React from "react";
import { FACTIONS, Faction, REGIONS } from "./engine/data";
import { GameState, contested, unstable } from "./engine/engine";
import { ARRAKIS } from "./map/arrakis";
import { GROUND, NIGHT, PALE, PIECE, groundMarkup, regionPath } from "./map/draw";
import { Pick, samePick } from "./play/picks";
import { Theme } from "./themes/theme";

/** How far the followers of a region stand apart, and how large they are drawn. */
const SPREAD = 74;
const SCALE = 1.7;
/** The followers stand this far under the name. */
const UNDER = 76;

interface Props {
  theme: Theme;
  state: GameState;
  /** What can be tapped now: regions, or followers. */
  choices: Pick[];
  /** What was tapped for the move in hand. */
  chosen: Pick[];
  onPick: (pick: Pick) => void;
}

/** The map with everything on it. A dashed edge can be chosen, a solid one is chosen. */
export function Board({ theme, state, choices, chosen, onPick }: Props) {
  const [w, h] = ARRAKIS.size;
  // The land is a large drawing that never changes: React leaves it alone.
  const ground = React.useMemo(() => ({ __html: groundMarkup() }), []);
  const now = state.result ? null : contested(state);
  const can = (p: Pick) => choices.some((c) => samePick(c, p));
  const is = (p: Pick) => chosen.some((c) => samePick(c, p));
  const press = (p: Pick) => ({
    role: "button",
    tabIndex: 0,
    onClick: () => onPick(p),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick(p)),
  });

  return (
    <svg className="board" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="The map of Arrakis">
      <g dangerouslySetInnerHTML={ground} />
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
        const [x, y0] = ARRAKIS.spots[r].name;
        const y = y0 + UNDER;
        const { followers, result } = state.regions[r];
        if (result)
          return (
            <g key={r} transform={`translate(${x} ${y})`} className="disc" data-disc={r}>
              <circle r="38" cy="4" fill={NIGHT} opacity=".5" />
              <circle r="37" fill={result === "unstable" ? NIGHT : theme.factions[result].color} stroke={PALE} strokeWidth="4" />
              {result === "unstable" ? <path d="M-14 -14L14 14M14 -14L-14 14" stroke={PALE} strokeWidth="6" /> : <path d={PIECE[result]} fill={PALE} transform="scale(1.05)" />}
            </g>
          );
        const here = FACTIONS.filter((f) => followers[f]);
        return here.map((f, i) => {
          const pick: Pick = { k: "piece", region: r, faction: f };
          const open = can(pick);
          return (
            <g key={r + f} transform={`translate(${x + (i - (here.length - 1) / 2) * SPREAD} ${y})`} className={open ? "piece piece-choice" : "piece"} data-piece={`${r}:${f}`} aria-label={open ? `${theme.factions[f].name} in ${theme.regions[r]}` : undefined} {...(open ? press(pick) : {})}>
              {/* Room for a finger round the follower. */}
              <rect x={-SPREAD / 2} y="-46" width={SPREAD} height="92" fill="transparent" />
              {(open || is(pick)) && <circle r="35" className={is(pick) ? "ring-chosen" : "ring-choice"} />}
              <Follower theme={theme} faction={f} n={followers[f]} />
            </g>
          );
        });
      })}
      <Ship theme={theme} n={unstable(state)} />
    </svg>
  );
}

function Follower({ theme, faction, n }: { theme: Theme; faction: Faction; n: number }) {
  return (
    <g transform={`scale(${SCALE})`}>
      <path d={PIECE[faction]} transform="translate(0 3)" fill={NIGHT} opacity=".55" stroke={NIGHT} strokeWidth="5" strokeLinejoin="round" />
      <path d={PIECE[faction]} fill={theme.factions[faction].color} stroke={PALE} strokeWidth="3" strokeLinejoin="round" />
      <text y={faction === "scottish" ? 13 : 9} className="piece-count" fill={theme.factions[faction].ink}>
        {n}
      </text>
    </g>
  );
}

/** The ship of the invaders, in the dark beside the land, with a place for each unstable region. */
function Ship({ theme, n }: { theme: Theme; n: number }) {
  const hull = "M-94 0Q-84 -33 0 -36Q84 -33 94 0Q84 33 0 36Q-84 33 -94 0Z";
  return (
    <g transform="translate(884 1176)" aria-label={`${theme.invader}: ${n} of 3 regions unstable`}>
      <path d={hull} fill={NIGHT} stroke={NIGHT} strokeWidth="14" />
      <path d={hull} fill="#33424e" stroke={PALE} strokeWidth="2.4" />
      {[-36, 0, 36].map((x, i) => (
        <g key={x}>
          <circle cx={x} r="13" fill={i < n ? PALE : NIGHT} stroke={PALE} strokeWidth="2" />
          {i < n && <path d={`M${x - 6} -6l12 12m0 -12l-12 12`} stroke={NIGHT} strokeWidth="3.5" />}
        </g>
      ))}
      <text y="66" className="ship-name">
        {theme.invader}
      </text>
    </g>
  );
}
