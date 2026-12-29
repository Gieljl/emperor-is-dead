// The game told back for History: every move in order, under the power
// struggle it was made in. Nothing is worked out here but where each move belongs.

import { CardId, Faction, RegionId } from "../engine/data";
import { Count, Effect, GameState, RegionResult, Result, Seat, afterEffect, contested } from "../engine/engine";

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

/**
 * The positions of the game with one more for each card that was followed by a summons: the board after
 * the card, before the follower went to the court. So a card and its summons are two steps to look back at.
 */
export function perAction(states: GameState[]): GameState[] {
  const out = [states[0]];
  for (let i = 1; i < states.length; i++) {
    const next = states[i];
    const play = next.events.find((e) => e.t === "play");
    const k = next.events.findIndex((e) => e.t === "summon");
    if (play?.t !== "play" || k < 0) {
      out.push(next);
      continue;
    }
    const mid = afterEffect(states[i - 1], play.effect);
    mid.events = next.events.slice(0, k);
    // The card has left the hand by then.
    mid.players = mid.players.map((p, seat) => (seat === play.seat ? { ...p, hand: next.players[seat].hand, played: next.players[seat].played } : p));
    out.push(mid, { ...next, events: next.events.slice(k) });
  }
  return out;
}

/** `states` are the positions of the game: before the first move, and after each one. */
export function storyOf(states: GameState[]): Chapter[] {
  const chapters: Chapter[] = [];
  for (let step = 1; step < states.length; step++) {
    const before = states[step - 1];
    const told: Told = { step, seat: before.turn };
    for (const e of states[step].events) {
      if (e.t === "pass" || e.t === "play" || e.t === "summon") told.seat = e.seat;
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
