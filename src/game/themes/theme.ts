import { CardId, Faction, RegionId } from "../engine/data";

/**
 * How the game looks and what things are called. The rules know nothing of
 * this: they keep their own ids ("moray", "scottish") whatever the theme, so
 * every theme plays by the same rules on the same borders.
 */
export interface Theme {
  /** The name of the game. The only place in the code where it stands. */
  title: string;
  /** One line under the title. */
  tagline: string;
  regions: Record<RegionId, string>;
  factions: Record<Faction, { name: string; color: string; ink: string }>;
  cards: Record<CardId, { name: string; text: string }>;
  /** Who comes when three regions are unstable. */
  invader: string;
  /** What the winner of a coronation takes. */
  throne: string;
}
