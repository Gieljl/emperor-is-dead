// The computer as a player. It knows no rule of its own: it takes every move
// the rules allow (effectsOf, summonsOf), looks at the board each would leave,
// and plays the one it likes best. The levels differ in how well they look.

import { CardId, FACTIONS, Faction, REGIONS } from "../engine/data";
import { GameState, Move, Seat, afterEffect, applyMove, effectsOf, summonsOf, teamsOf } from "../engine/engine";

export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

interface Taste {
  /** How much chance there is in what it picks: 0 always takes the best. */
  noise: number;
  /** Whether chance also has it play a card where a pass is as good. */
  whim: boolean;
  /**
   * What a card in hand is worth above the follower it will summon: the freedom to answer
   * later. The higher, the more patiently it passes and keeps cards for later struggles.
   */
  card: number;
  /**
   * How much more each further card kept back is worth. Without it a player answers card
   * with card until its hand is gone in the first struggle, or keeps them all to the last.
   */
  pace: number;
  /** Whether it thinks about the invasion at all. */
  invasion: boolean;
  /** How much it goes by how the game would end if nobody played another card (0 to 1). */
  settle: number;
}

const TASTE: Record<Level, Taste> = {
  easy: { noise: 0.9, whim: false, card: 0.5, pace: 0.5, invasion: false, settle: 0 },
  normal: { noise: 0.3, whim: true, card: 0.9, pace: 0.5, invasion: true, settle: 0.7 },
  hard: { noise: 0, whim: false, card: 0.5, pace: 0.5, invasion: true, settle: 1 },
};

const clip = (x: number, to = 3) => Math.max(-to, Math.min(to, x));

/**
 * How the game would end for these seats if nobody played another card: every struggle
 * decided by the board as it stands. Above 0 is a win, and the further the safer.
 */
function settled(s: GameState, mine: Seat[], others: Seat[]): number {
  const held: Record<Faction, number> = { scottish: 0, welsh: 0, english: 0 };
  const last: Record<Faction, number> = { scottish: -1, welsh: -1, english: -1 };
  let unstable = 0;
  for (let i = 0; i < s.order.length && unstable < 3; i++) {
    const { followers, result } = s.regions[s.order[i]];
    let won: Faction | null = null;
    if (result === "unstable") unstable += 1;
    else if (result) won = result;
    else {
      const most = Math.max(followers.scottish, followers.welsh, followers.english);
      const top = FACTIONS.filter((f) => followers[f] === most);
      if (most === 0 || top.length > 1) unstable += 1;
      else won = top[0];
    }
    if (won) (held[won] += 1), (last[won] = i);
  }
  if (unstable >= 3) {
    const sets = (seats: Seat[]) => Math.min(...FACTIONS.map((f) => seats.reduce((n, i) => n + s.players[i].court[f], 0)));
    return clip(sets(mine) - sets(others));
  }
  const [first, second] = [...FACTIONS].sort((a, b) => held[b] - held[a] || last[b] - last[a]);
  const best = (seats: Seat[], f: Faction) => Math.max(...seats.map((i) => s.players[i].court[f]));
  return clip(best(mine, first) - best(others, first)) + 0.3 * clip(best(mine, second) - best(others, second));
}

/** How good the position looks for a seat: above 0 is ahead. */
export function valueOf(s: GameState, seat: Seat, taste: Taste = TASTE.hard): number {
  const teams = teamsOf(s);
  const mine = teams.find((t) => t.includes(seat))!;
  if (s.result) return s.result.winners.includes(seat) ? (s.result.winners.length > mine.length ? 5 : 10) : -10;

  // Who will hold what: decided regions count whole, the others by who leads there now,
  // and less the later their struggle comes.
  const power: Record<Faction, number> = { scottish: 0, welsh: 0, english: 0 };
  let unstable = 0;
  for (const r of REGIONS) {
    const { followers, result } = s.regions[r];
    if (result === "unstable") unstable += 1;
    else if (result) power[result] += 1;
    else {
      const wait = s.order.indexOf(r) - s.struggle;
      const sure = Math.max(0.4, 0.95 - 0.08 * wait);
      const [a, b] = FACTIONS.map((f) => followers[f]).sort((x, y) => y - x);
      if (a === b) unstable += sure * 0.8;
      else power[FACTIONS.find((f) => followers[f] === a)!] += sure * (a - b > 1 ? 1 : 0.7);
    }
  }
  const weight = FACTIONS.map((f) => Math.exp(1.6 * power[f]));
  const all = weight[0] + weight[1] + weight[2];

  // At a coronation each player counts alone, and a teammate's win is a win.
  const others = s.players.map((_, i) => i).filter((i) => !mine.includes(i));
  const best = (seats: Seat[], f: Faction) => Math.max(...seats.map((i) => s.players[i].court[f]));
  let crown = 0;
  FACTIONS.forEach((f, i) => (crown += (weight[i] / all) * clip(best(mine, f) - best(others, f))));

  // At an invasion a team counts its followers together.
  const sets = (seats: Seat[]) => Math.min(...FACTIONS.map((f) => seats.reduce((n, i) => n + s.players[i].court[f], 0)));
  const theirs = Math.max(...teams.filter((t) => t !== mine).map(sets));
  const invasion = taste.invasion ? Math.min(0.95, (unstable / 3) ** 2) : 0;

  const guess = (1 - invasion) * crown + invasion * clip(sets(mine) - theirs);
  // How the game would end as the board stands says little while most struggles are still
  // to come: every card changes it, and whoever goes by it answers card with card until the
  // hand is gone. So it counts for more the further the game is.
  const settle = taste.settle * (s.struggle / (s.order.length - 1));
  const value = settle ? (1 - settle) * guess + settle * settled(s, mine, others) : guess;
  // Every card is a follower still to come, for whoever holds it, so playing one early gains
  // nothing by itself. A card kept for a later struggle is worth more than that: the last
  // word there. But only one card for each struggle still to come: more than that is better
  // played now. And the fewer cards are left for those struggles, the more each is worth,
  // so that a hand lasts the game.
  const later = s.order.length - 1 - s.struggle;
  const worth = (hand: number) => {
    let sum = Math.max(0, hand - later) * 0.9;
    for (let k = 1; k <= Math.min(hand, later); k++) sum += 1 + taste.card * (1 + taste.pace * (later - k));
    return sum;
  };
  const held = (seats: Seat[]) => seats.reduce((n, i) => n + worth(s.players[i].hand.length), 0);
  return value + held(mine) - held(others) / (teams.length - 1);
}

/** Every move the seat to play can make, with how the board looks to it afterwards, the best first. */
function movesOf(s: GameState, taste: Taste, noise: () => number): { move: Move; value: number; luck: number }[] {
  const seat = s.turn;
  const pass: Move = { t: "pass", seat };
  const found: { move: Move; value: number; luck: number }[] = [];
  /** `luck` is the chance in a value: taken off, it is how the board really looks. */
  const add = (move: Move, after: GameState) => {
    const luck = noise();
    found.push({ move, value: valueOf(after, seat, taste) + luck, luck });
  };
  add(pass, applyMove(s, pass));
  for (const card of new Set<CardId>(s.players[seat].hand)) {
    for (const effect of effectsOf(s, seat, card)) {
      const after = afterEffect(s, effect);
      after.players[seat].hand.splice(after.players[seat].hand.indexOf(card), 1);
      const summons = summonsOf(after);
      for (const summon of summons.length ? summons : [null]) {
        // The follower is taken and put back, rather than a copy of the board made for each.
        if (summon) (after.regions[summon.region].followers[summon.faction] -= 1), (after.players[seat].court[summon.faction] += 1);
        add({ t: "play", seat, card, effect, summon }, after);
        if (summon) (after.regions[summon.region].followers[summon.faction] += 1), (after.players[seat].court[summon.faction] -= 1);
      }
    }
  }
  return found.sort((a, b) => b.value - a.value);
}

/** How many of its best moves the hard level thinks through. */
const WIDTH = 6;

/** The move the computer makes for the seat whose turn it is. `random` gives numbers from 0 to 1. */
export function chooseMove(s: GameState, level: Level, random: () => number = Math.random): Move {
  const seat = s.turn;
  const taste = TASTE[level];
  // Two draws make a bell-shaped chance, so a weak level errs a little often and badly now and then.
  const noise = () => (taste.noise ? (random() + random() - 1) * 2 * taste.noise : 0);
  const moves = movesOf(s, taste, noise);
  if (level !== "hard") {
    if (taste.whim) return moves[0].move;
    // Among so many cards to play there is always one that chance makes look good, so a
    // level that errs much would play its whole hand at once. Chance picks which card,
    // and whether to play it at all is weighed once against a pass.
    const play = moves.find((m) => m.move.t === "play");
    const pass = moves.find((m) => m.move.t === "pass")!;
    return play && play.value - play.luck + noise() > pass.value - pass.luck ? play.move : pass.move;
  }

  // The hard level also looks at the answer: for each of its best moves, what the next
  // player would do, and how the board looks after that.
  let best = moves[0].move;
  let bestValue = -Infinity;
  let play: Move | null = null;
  let playValue = -Infinity;
  const tried = moves.slice(0, WIDTH);
  if (!tried.some((m) => m.move.t === "pass")) tried.push(moves.find((m) => m.move.t === "pass")!);
  for (const { move } of tried) {
    let after = applyMove(s, move);
    if (!after.result && after.turn !== seat) after = applyMove(after, movesOf(after, taste, () => 0)[0].move);
    const value = valueOf(after, seat, taste);
    if (value > bestValue) (bestValue = value), (best = move);
    if (move.t === "play" && value > playValue) (playValue = value), (play = move);
  }
  // Looking one answer ahead, whoever is behind sees every card answered and would wait
  // until the game is lost. So it does not let a struggle go by that leaves it behind:
  // when its pass would decide a region and it is not winning as things stand, it plays.
  if (best.t === "pass" && play && s.passes === s.players.length - 1) {
    const mine = teamsOf(s).find((t) => t.includes(seat))!;
    const others = s.players.map((_, i) => i).filter((i) => !mine.includes(i));
    if (settled(applyMove(s, best), mine, others) <= 0) best = play;
  }
  return best;
}
