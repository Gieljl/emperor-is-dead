// The fixed parts of the game: factions, regions and their borders, and the cards.

export const FACTIONS = ["scottish", "welsh", "english"] as const;
export type Faction = (typeof FACTIONS)[number];

export const REGIONS = ["moray", "strathclyde", "lancaster", "northumbria", "gwynedd", "warwick", "essex", "devon"] as const;
export type RegionId = (typeof REGIONS)[number];

/** Each border once. Read from the map; strathclyde-lancaster and lancaster-gwynedd are short ones. */
export const BORDERS: readonly (readonly [RegionId, RegionId])[] = [
  ["moray", "strathclyde"],
  ["strathclyde", "lancaster"],
  ["strathclyde", "northumbria"],
  ["lancaster", "northumbria"],
  ["lancaster", "gwynedd"],
  ["lancaster", "warwick"],
  ["northumbria", "warwick"],
  ["northumbria", "essex"],
  ["gwynedd", "warwick"],
  ["gwynedd", "devon"],
  ["warwick", "essex"],
  ["warwick", "devon"],
  ["essex", "devon"],
];

export const NEIGHBORS = Object.fromEntries(
  REGIONS.map((r) => [r, REGIONS.filter((o) => BORDERS.some(([a, b]) => (a === r && b === o) || (a === o && b === r)))]),
) as Record<RegionId, RegionId[]>;

export const HOME: Record<Faction, RegionId> = { scottish: "moray", welsh: "gwynedd", english: "essex" };

/** The cards of the basic game. A player has two Assembles, which are the same card twice. */
export const CARDS = ["scottishSupport", "welshSupport", "englishSupport", "assemble", "negotiate", "manoeuvre", "outmanoeuvre"] as const;
export type CardId = (typeof CARDS)[number];

export const STARTING_HAND: readonly CardId[] = ["scottishSupport", "welshSupport", "englishSupport", "assemble", "assemble", "negotiate", "manoeuvre", "outmanoeuvre"];

export const SUPPORT_OF: Partial<Record<CardId, Faction>> = { scottishSupport: "scottish", welshSupport: "welsh", englishSupport: "english" };

/** Followers of each faction in the game: two of each go back to the box with two players. */
export const followersPerFaction = (players: number) => (players === 2 ? 16 : 18);
export const PER_REGION = 4;
export const HOME_FOLLOWERS = 2;
export const COURT_START = 2;
/** With this many unstable regions the game ends in an invasion. */
export const INVASION_AT = 3;
