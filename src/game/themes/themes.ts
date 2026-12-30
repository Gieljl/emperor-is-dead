import * as React from "react";
import { loadSettings, onSettings } from "../settings";
import { DUNE } from "./dune";
import { Theme } from "./theme";
import { WARDEN } from "./warden";

/** Every theme a player can choose in Settings, the first being the one a device starts with. */
export const THEMES: readonly Theme[] = [DUNE, WARDEN];

/** The theme with this id, or the first one for an id this version does not know. */
export const themeOf = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** The theme chosen on this device. It follows Settings at once, in a game that is going on too: a game keeps no names. */
export function useTheme(): Theme {
  const id = React.useSyncExternalStore(onSettings, () => loadSettings().theme);
  return themeOf(id);
}
