import { Faction } from "./engine/data";
import { PIECE } from "./map/draw";
import { Theme } from "./themes/theme";

/** A follower as a small sign: the shape and colour of its faction. */
export function PieceIcon({ theme, faction, size = 18 }: { theme: Theme; faction: Faction; size?: number }) {
  return (
    <svg className="piece-icon" width={size} height={size} viewBox="-20 -22 40 46" aria-hidden="true">
      <path d={PIECE[faction]} fill={theme.factions[faction].color} stroke="var(--pale)" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

/** Signs that work the screen: plain lines. */
export function Sign({ name }: { name: "plus" | "minus" | "whole" | "close" | "menu" }) {
  const d = {
    plus: "M5 12H19M12 5V19",
    minus: "M5 12H19",
    whole: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
    close: "M6 6L18 18M18 6L6 18",
    menu: "M4 7H20M4 12H20M4 17H20",
  }[name];
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
