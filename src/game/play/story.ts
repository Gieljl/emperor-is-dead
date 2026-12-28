// The game told back for History: every move in order, under the power
// struggle it was made in. Nothing is worked out here but where each move belongs.

import { CardId, Faction, RegionId } from "../engine/data";
import { Count, Effect, GameState, RegionResult, Result, Seat, contested } from "../engine/engine";

/** One move, and what it led to. */
export interface Told {
  /** The position this move led to: its number among the positions of the game. */
  step: number;
  seat: Seat;
  /** The card played; none for a pass. */
  play?: { card: CardId; effect: Effect };
  summon?: { region: RegionId; faction: Faction };
  /** The power struggle this move decided. */
  struggle?: { region: RegionId; followers: Count; result: RegionResult };
  end?: Result;
}

/** The moves of one power struggle. */
export interface Chapter {
  /** Which struggle, from 0. */
  n: number;
  /** The region it was about in the end: Negotiate can change it on the way. */
  region: RegionId;
  /** How it ended, once it has. */
  result?: RegionResult;
  moves: Told[];
}

/** `states` are the positions of the game: before the first move, and after each one. */
export function storyOf(states: GameState[]): Chapter[] {
  const chapters: Chapter[] = [];
  for (let step = 1; step < states.length; step++) {
    const before = states[step - 1];
    const told: Told = { step, seat: before.turn };
    for (const e of states[step].events) {
      if (e.t === "pass" || e.t === "play") told.seat = e.seat;
      if (e.t === "play") told.play = { card: e.card, effect: e.effect };
      else if (e.t === "summon") told.summon = { region: e.region, faction: e.faction };
      else if (e.t === "struggle") told.struggle = { region: e.region, followers: e.followers, result: e.result };
      else if (e.t === "end") told.end = e.result;
    }
    let chapter = chapters.at(-1);
    if (chapter?.n !== before.struggle) {
      chapter = { n: before.struggle, region: contested(before)!, moves: [] };
      chapters.push(chapter);
    }
    chapter.moves.push(told);
    chapter.region = told.struggle?.region ?? contested(states[step]) ?? chapter.region;
    if (told.struggle) chapter.result = told.struggle.result;
  }
  return chapters;
}

/** The chapter a position belongs to: that of the move that led to it. */
export const chapterAt = (chapters: Chapter[], step: number) => chapters.find((c) => c.moves.some((m) => m.step === step));
