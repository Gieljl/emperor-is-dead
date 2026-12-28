// What the player set on this device. It is kept apart from the games, so that a game never depends on it.

const KEY = "emperor:settings";

export interface Settings {
  /** Pieces and cards are seen moving. Off: everything stands where it ends up at once. */
  animations: boolean;
}

const DEFAULTS: Settings = { animations: true };

export function loadSettings(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return { animations: kept.animations !== false };
  } catch {
    return DEFAULTS;
  }
}

/** The style sheets read the choice from the page itself. */
function show(settings: Settings) {
  if (typeof document === "undefined") return;
  if (settings.animations) delete document.documentElement.dataset.still;
  else document.documentElement.dataset.still = "";
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* no storage: it holds until the page closes */
  }
  show(settings);
}

show(loadSettings());

/** Whether the screen should stand still: the player turned animations off, here or on the whole device. */
export const still = () =>
  (typeof document !== "undefined" && document.documentElement.dataset.still !== undefined) || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
