// The moments a trial version can open at. Each is a whole game from its
// start, so History and taking back work in it.

import { Level, chooseMove } from "../src/game/ai/ai";
import { GameState, Move, applyMove, newGame } from "../src/game/engine/engine";
import { makeRng } from "../src/game/engine/rng";
import { Saved } from "../src/game/saved";

/** A game played on from its start by the computer in every seat, until `stop` says so on a turn of the first player. */
function played(saved: Saved, stop: (s: GameState) => boolean): Saved {
  const random = makeRng(saved.seed);
  let s = newGame(saved.names.length, saved.seed);
  const moves: Move[] = [];
  while (!s.result && !(s.turn === 0 && stop(s))) {
    const move = chooseMove(s, "hard", random);
    moves.push(move);
    s = applyMove(s, move);
  }
  return { ...saved, moves };
}

const alone = (level: Level, seed: number): Saved => ({ v: 1, names: ["Player 1", "Computer"], computers: [null, level], seed, moves: [] });
const people = (seed: number): Saved => ({ v: 1, names: ["Ada", "Bram", "Cato"], computers: [null, null, null], seed, moves: [] });
const teams = (level: Level, seed: number): Saved => ({ v: 1, names: ["Ada", "Computer 2", "Cato", "Computer 4"], computers: [null, level, null, level], seed, moves: [] });

export const MOMENTS: Record<string, (level: Level, seed: number) => Saved | null> = {
  /** The start screen. */
  start: () => null,
  /** Against the computer, before the first move. */
  first: (level, seed) => alone(level, seed),
  /** Against the computer, after the third power struggle. */
  middle: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 3),
  /** Against the computer, with one region left to decide. */
  late: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 7),
  /** The end of a game against the computer. */
  end: (level, seed) => played(alone(level, seed), () => false),
  /** Three people on one device, after the second struggle. */
  people: (_, seed) => played(people(seed), (s) => s.struggle >= 2),
  /** Four in two teams, people and computers, after the second struggle. */
  teams: (level, seed) => played(teams(level, seed), (s) => s.struggle >= 2),
};
