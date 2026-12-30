/**
 * What's new: the important news of each release, newest first. A player who
 * opens the game after an update sees, once, the releases they have not seen
 * yet. Add an entry only for news worth a popup (a new way to play, rules
 * that change, a big new feature); fixes and small touches need none, and
 * then the update shows nothing. A fix worth telling can go along in such an
 * entry.
 *
 * Write the notes as they were true on the day: they are history, so they do
 * not follow later changes. The names of the theme (the game, its factions,
 * regions and cards) stay out of them.
 */
export interface Release {
  /** The release's date (YYYY-MM-DD), with a letter after it for a second release that day. Never changed once out. */
  id: string;
  title: string;
  /** The date as shown. */
  date: string;
  items: NewsItem[];
}

/**
 * What a line of news is about, said in a word before it: something new, something
 * that works or reads better, something that works differently now, or a mistake put right.
 */
export type NewsTag = "new" | "improved" | "changed" | "fixed";

export const NEWS_TAG_NAME: Record<NewsTag, string> = { new: "New", improved: "Improved", changed: "Changed", fixed: "Fixed" };

export interface NewsItem {
  tag: NewsTag;
  text: string;
}

export const RELEASES: Release[] = [
  {
    id: "2026-12-30",
    title: "A second theme",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "A choice of theme in Settings: the same game on another world, with its own names for the regions, the factions and the cards. A game that is going on takes the new names at once." },
    ],
  },
  {
    id: "2026-12-29",
    title: "A tutorial",
    date: "29 December 2026",
    items: [
      { tag: "new", text: "Learn to play: two short lessons on the map itself, one on your first turns and one on the end of a game. On the homepage, and behind the signpost where a game starts." },
    ],
  },
  {
    id: "2026-12-28",
    title: "Online, and looking back",
    date: "28 December 2026",
    items: [
      { tag: "new", text: "Play online with two to four, each on their own device: send a friend the link, or open your game to anyone in the waiting room. With a clock, a chat and a rematch." },
      { tag: "new", text: "History is a button on the map: the map shows any moment of the game, move by move. Timeline and Log beside it show the whole game at a glance." },
      { tag: "new", text: "What's new, in Settings, tells what an update brought." },
      { tag: "improved", text: "The cards of your hand lie side by side, each with its whole picture. Swipe to see the rest." },
      { tag: "improved", text: "What you can choose on the map comes up off the board, and a tap on a region brings it near to choose a follower." },
      { tag: "changed", text: "The supply stands in the corner of the map, a piece and a number for each faction." },
    ],
  },
];

/** At most this many releases in one popup: someone back after a long time gets the latest. */
const MAX_SHOWN = 3;

/**
 * The releases a player has not seen, newest first. `seen` is the id of the
 * latest one they saw. A new player (`returning` false) gets none: to them
 * everything is new. A player from before there was news gets the latest,
 * and so does one whose last seen release is no longer on the list.
 */
export function unseenReleases(seen: string | null, returning: boolean, releases: Release[] = RELEASES): Release[] {
  if (seen === null) return returning ? releases.slice(0, 1) : [];
  const i = releases.findIndex((r) => r.id === seen);
  return (i === -1 ? releases.slice(0, 1) : releases.slice(0, i)).slice(0, MAX_SHOWN);
}

/** How many releases What's new shows when it is opened to read again, newest first. */
export const HISTORY_SHOWN = 10;

/** The latest releases, for reading them again. */
export const latestReleases = () => RELEASES.slice(0, HISTORY_SHOWN);

export const SEEN_KEY = "emperor:news-seen";

/** Mark every release as seen on this device. */
export function markNewsSeen() {
  try {
    if (RELEASES.length) localStorage.setItem(SEEN_KEY, RELEASES[0].id);
  } catch {
    /* no storage: the news shows again next time */
  }
}

/**
 * The news to show when the game opens on this device. A new player's device
 * is marked up to date at once. With `holdOff` (the game opens for something
 * else, such as an invite) nothing shows now, and the news waits for the next
 * time.
 */
export function newsOnOpening(holdOff: boolean): Release[] {
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    // Anything else this game keeps on the device means the player was here before.
    const returning = Object.keys(localStorage).some((k) => k.startsWith("emperor:") && k !== SEEN_KEY);
    if (seen === null && !returning) {
      markNewsSeen();
      return [];
    }
    return holdOff ? [] : unseenReleases(seen, returning);
  } catch {
    return [];
  }
}
