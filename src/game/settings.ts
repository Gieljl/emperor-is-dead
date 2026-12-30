// What the player set on this device. It is kept apart from the games, so that a game never depends on it.

const KEY = "emperor:settings";

export interface Settings {
  /** Pieces and cards are seen moving. Off: everything stands where it ends up at once. */
  animations: boolean;
  /** The id of the theme (`themes/themes.ts`): what the game and everything in it is called. Empty: the first one. */
  theme: string;
}

const DEFAULTS: Settings = { animations: true, theme: "" };

function read(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return { animations: kept.animations !== false, theme: typeof kept.theme === "string" ? kept.theme : "" };
  } catch {
    return DEFAULTS;
  }
}

/** What is in storage, as it stands there. */
function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// What holds now, and the storage it was read from: a device without storage still keeps a choice until the page closes.
let now: Settings | null = null;
let from: string | null = null;

export function loadSettings(): Settings {
  const kept = stored();
  if (!now || kept !== from) {
    now = read();
    from = kept;
  }
  return now;
}

/** The style sheets read the choice from the page itself. */
function show(settings: Settings) {
  if (typeof document === "undefined") return;
  if (settings.animations) delete document.documentElement.dataset.still;
  else document.documentElement.dataset.still = "";
}

const listeners = new Set<() => void>();

/** Tells when a setting changed, for what is on screen meanwhile. Gives back how to stop listening. */
export function onSettings(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function storeSettings(settings: Settings) {
  now = settings;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* no storage: it holds until the page closes */
  }
  from = stored();
  show(settings);
  for (const listener of listeners) listener();
}

show(loadSettings());

/** Whether the screen should stand still: the player turned animations off, here or on the whole device. */
export const still = () =>
  (typeof document !== "undefined" && document.documentElement.dataset.still !== undefined) || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
