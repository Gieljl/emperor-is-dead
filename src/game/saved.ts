// A game on this device: how it began and every move since. The position is
// worked out again from those, so looking back needs nothing stored.

import { Level } from "./ai/ai";
import { GameState, Move, applyMove, newGame } from "./engine/engine";
import { LESSONS, Progress, upToDate } from "./tutorial/lessons";

export const STORAGE_KEY = "emperor:v1";

export interface Saved {
  v: 1;
  names: string[];
  /** For each seat the level of the computer that plays it. A game from before the computer has none. */
  computers?: (Level | null)[];
  seed: number;
  moves: Move[];
  /** A lesson of the tutorial: the game starts where the lesson does, and this is the step it is at. */
  tutorial?: Progress;
}

/** Every position of the game: before the first move, and after each one. */
export function replay(saved: Saved): GameState[] {
  const states = [saved.tutorial ? LESSONS[saved.tutorial.lesson].start() : newGame(saved.names.length, saved.seed)];
  for (const move of saved.moves) states.push(applyMove(states.at(-1)!, move));
  return states;
}

export function loadSaved(): Saved | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
    if (!stored || stored.v !== 1) return null;
    const saved = upToDate(stored);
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
