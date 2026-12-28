// A game on this device: how it began and every move since. The position is
// worked out again from those, so looking back needs nothing stored.

import { Level } from "./ai/ai";
import { GameState, Move, applyMove, newGame } from "./engine/engine";

export const STORAGE_KEY = "emperor:v1";

export interface Saved {
  v: 1;
  names: string[];
  /** For each seat the level of the computer that plays it. A game from before the computer has none. */
  computers?: (Level | null)[];
  seed: number;
  moves: Move[];
}

/** Every position of the game: before the first move, and after each one. */
export function replay(saved: Saved): GameState[] {
  const states = [newGame(saved.names.length, saved.seed)];
  for (const move of saved.moves) states.push(applyMove(states.at(-1)!, move));
  return states;
}

export function loadSaved(): Saved | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
    if (!saved || saved.v !== 1) return null;
    replay(saved);
    return saved;
  } catch {
    // Nothing stored, no storage, or a game this version cannot play on.
    return null;
  }
}

export function storeSaved(saved: Saved | null) {
  try {
    if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* no storage: the game lasts until the page closes */
  }
}
