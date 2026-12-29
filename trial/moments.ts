// The moments a trial version can open at. Each is a whole game from its
// start, so History and taking back work in it.

import { Level, chooseMove } from "../src/game/ai/ai";
import { GameState, Move, applyMove, newGame } from "../src/game/engine/engine";
import { nextPicks, waysOf } from "../src/game/play/picks";
import { makeRng } from "../src/game/engine/rng";
import type { Opening } from "../src/game/Game";
import { Saved } from "../src/game/saved";
import { LESSONS, LessonId, goToStep, movesBefore, startLesson } from "../src/game/tutorial/lessons";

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

/** A lesson of the tutorial at one of its steps, with every move the lesson has before it. */
function lesson(id: LessonId, step = 0): Saved {
  const moves: Move[] = [];
  let s = LESSONS[id].start();
  for (const at of LESSONS[id].steps.slice(0, step)) {
    if (at.k === "read") continue;
    const move: Move = at.k === "watch" ? at.reply : at.k === "pass" ? { t: "pass", seat: 0 } : { t: "play", seat: 0, card: at.card, effect: nextPicks(waysOf(s, 0, at.card), at.picks).done!, summon: at.summon };
    moves.push(move);
    s = applyMove(s, move);
  }
  if (moves.length !== movesBefore(LESSONS[id], step)) throw new Error("The lesson has no such step.");
  return goToStep({ ...startLesson(id, "Player 1"), moves }, step);
}

export const MOMENTS: Record<string, (level: Level, seed: number) => Saved | null> = {
  /** The homepage, with nothing going on. */
  home: () => null,
  /** Where games start: a new game on this device. */
  start: () => null,
  /** Where games start, with a game in progress on this device. */
  games: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 3),
  /** The homepage with that game to go on with. */
  continue: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 3),
  /** Settings, over the start. */
  settings: () => null,
  /** The rulebook, at its cards and at the buttons of the screen. */
  rules: () => null,
  buttons: () => null,
  /** The menu of a game. */
  menu: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 3),
  /** Against the computer, before the first move. */
  first: (level, seed) => alone(level, seed),
  /** Against the computer, after the third power struggle. */
  middle: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 3),
  /** Against the computer, with one region left to decide. */
  late: (level, seed) => played(alone(level, seed), (s) => s.struggle >= 7),
  /** The end of a game against the computer. */
  end: (level, seed) => played(alone(level, seed), () => false),
  /** The tutorial: its two lessons from their first step, and each at a later one. */
  lesson1: () => lesson("first"),
  lesson2: () => lesson("end"),
  "lesson1-hand": () => lesson("first", 5),
  "lesson1-card": () => lesson("first", 8),
  "lesson1-pass": () => lesson("first", 10),
  "lesson2-order": () => lesson("end", 6),
  "lesson2-card": () => lesson("end", 7),
  "lesson2-end": () => lesson("end", LESSONS.end.steps.length - 1),
  /** Three people on one device, after the second struggle. */
  people: (_, seed) => played(people(seed), (s) => s.struggle >= 2),
  /** Four in two teams, people and computers, after the second struggle. */
  teams: (level, seed) => played(teams(level, seed), (s) => s.struggle >= 2),
};

/** What a moment opens that is no game: a page of the start, or a popup over it. The others open their game. */
export const OPENINGS: Record<string, Opening> = {
  home: { screen: "home" },
  start: { screen: "camp", tab: "device" },
  games: { screen: "camp", tab: "games" },
  continue: { screen: "home" },
  settings: { screen: "camp", tab: "device", popup: "settings" },
  rules: { screen: "camp", tab: "device", popup: "rules", chapter: "cards" },
  buttons: { screen: "camp", tab: "device", popup: "rules", chapter: "screen" },
};
