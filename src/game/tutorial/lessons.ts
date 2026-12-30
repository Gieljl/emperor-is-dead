// The tutorial: two short lessons on the real table, each from a fixed start
// against a computer that plays what is written here. A lesson is a row of
// steps. A step is read, or it asks for a move of the player, or it waits for
// the computer's move. The player can only tap what the step asks for, so a
// lesson always plays out as written: lessons.test.ts plays both through.
//
// The words use the names of the theme. The regions and followers they speak
// of are the ones of the fixed starts below, and the test checks those.

import { CardId, FACTIONS, Faction, HOME, RegionId, STARTING_HAND } from "../engine/data";
import { GameState, Move, Summon, newGame } from "../engine/engine";
import { Pick } from "../play/picks";
import type { Saved } from "../saved";
import { Theme } from "../themes/theme";

export type LessonId = "first" | "end";

/** Raised whenever a lesson changes: one saved under another script starts again. */
export const LESSONS_VERSION = 1;

/** Where the player is in a lesson. Kept with the game on the device. */
export interface Progress {
  lesson: LessonId;
  step: number;
  v: number;
}

/** What a step points at on the screen. */
export type Spot =
  | { k: "order"; region?: RegionId }
  | { k: "court"; seat: number }
  | { k: "hand" }
  | { k: "card"; card: CardId }
  | { k: "pass" }
  | { k: "confirm" }
  | { k: "region"; region: RegionId }
  | { k: "invader" };

/** The words of a step: they take the names from the theme. */
type Words = (theme: Theme) => string;

interface Read {
  k: "read";
  title: Words;
  text: Words;
  spots?: Spot[];
  /** A picture under the words: the three powers, or each court's complete sets. */
  figure?: "powers" | "sets";
}

/** A card the player plays, tap by tap: a sentence for each tap. */
interface Play {
  k: "play";
  title: Words;
  card: CardId;
  picks: Pick[];
  summon: Summon;
  say: { card: Words; picks: Words[]; summon: Words; confirm: Words };
}

interface Pass {
  k: "pass";
  title: Words;
  text: Words;
}

/** The computer's turn: the move it makes. */
interface Watch {
  k: "watch";
  title: Words;
  text: Words;
  reply: Move;
}

export type Step = Read | Play | Pass | Watch;

export interface Lesson {
  id: LessonId;
  name: string;
  /** One sentence on what it teaches. */
  about: string;
  start: () => GameState;
  steps: Step[];
}

/** The player sits at seat 0, the computer at seat 1. */
const ME = 0;
const COMPUTER = 1;

const region = (r: RegionId): Pick => ({ k: "region", region: r });
/** A follower from the card, put into a region. */
const put = (r: RegionId, faction: Faction): Pick => ({ k: "put", region: r, faction });
const piece = (r: RegionId, faction: Faction): Pick => ({ k: "piece", region: r, faction });
const says = (text: string): Words => () => text;

// ------------------------------------------------------------ lesson 1

/** A start where the first region is tied between two powers, and the player's court holds two followers of one of them. */
export const FIRST_SEED = 17593;
const FIRST = "devon";
const LAST = "northumbria";

const first: Lesson = {
  id: "first",
  name: "Your first turns",
  about: "The goal, your court, your first card and the first power struggle.",
  start: () => newGame(2, FIRST_SEED),
  steps: [
    {
      k: "read",
      title: (t) => t.title,
      text: (t) => `Three powers fight over ${t.world}. You lead none of them: you gather their followers at your court, and win with the power that comes out on top.`,
      figure: "powers",
    },
    {
      k: "read",
      title: says("The map"),
      text: (t) => `${t.world} has eight regions, with followers of the three powers in them. Each power is at home in one: ${FACTIONS.map((f) => `the ${t.factions[f].name} in ${t.regions[HOME[f]]}`).join(", ")}.`,
      spots: FACTIONS.map((f) => ({ k: "region", region: HOME[f] })),
    },
    {
      k: "read",
      title: says("Power struggles"),
      text: (t) => `The regions are decided one by one, in this order. The power with the most followers in a region takes it. ${t.regions[FIRST]} is first.`,
      spots: [{ k: "order" }, { k: "region", region: FIRST }],
    },
    {
      k: "read",
      title: says("The goal"),
      text: (t) => `After the eighth struggle the power with the most regions rules ${t.world}. The player with the most of its followers at court wins.`,
    },
    {
      k: "read",
      title: says("Your court"),
      text: (t) => `You start with two ${t.factions.english.name} at court. So for now you want the ${t.factions.english.name} to take regions.`,
      spots: [{ k: "court", seat: ME }],
    },
    {
      k: "read",
      title: says("Your hand"),
      text: says("You have eight cards for the whole game, and a card played is gone. On your turn you play one card, or you pass."),
      spots: [{ k: "hand" }],
    },
    {
      k: "read",
      title: (t) => `A tie in ${t.regions[FIRST]}`,
      text: (t) => `In ${t.regions[FIRST]} the ${t.factions.welsh.name} and the ${t.factions.english.name} are tied, two each. Your card ${t.cards.assemble.name} places one follower of each power from the supply.`,
      spots: [{ k: "region", region: FIRST }],
    },
    {
      k: "read",
      title: says("Summoning"),
      text: says("After every card you summon: one follower goes from the map to your court. There it counts for you at the end, but the map has lost it."),
      spots: [{ k: "court", seat: ME }],
    },
    {
      k: "play",
      title: (t) => t.cards.assemble.name,
      card: "assemble",
      picks: [put(LAST, "scottish"), put(LAST, "welsh"), put(FIRST, "english")],
      summon: { region: "essex", faction: "english" },
      say: {
        card: (t) => `Swipe your hand to ${t.cards.assemble.name} and tap it.`,
        picks: [
          (t) => `The ${t.factions.scottish.name} first: tap ${t.regions[LAST]}, which is decided last.`,
          (t) => `The ${t.factions.welsh.name}: ${t.regions[LAST]} again, away from ${t.regions[FIRST]}.`,
          (t) => `The ${t.factions.english.name}: tap ${t.regions[FIRST]}, to break the tie.`,
        ],
        summon: (t) => `Now summon: tap one of the ${t.factions.english.name} in ${t.regions.essex}.`,
        confirm: (t) => `The ${t.factions.english.name} lead ${t.regions[FIRST]}, three to two. Press Confirm.`,
      },
    },
    {
      k: "watch",
      title: says("The computer's turn"),
      text: says("It plays a card and summons a follower too. Watch the map."),
      reply: { t: "play", seat: COMPUTER, card: "scottishSupport", effect: { t: "place", put: [{ region: "strathclyde", faction: "scottish", n: 2 }] }, summon: { region: "moray", faction: "scottish" } },
    },
    {
      k: "pass",
      title: says("Pass"),
      text: (t) => `The computer left ${t.regions[FIRST]} alone, and it stands as you want it. Press Pass: you keep your cards for later regions.`,
    },
    {
      k: "watch",
      title: says("The computer passes too"),
      text: says("When everyone passes in a row, the next region is decided."),
      reply: { t: "pass", seat: COMPUTER },
    },
    {
      k: "read",
      title: (t) => `${t.regions[FIRST]} is decided`,
      text: (t) => `The ${t.factions.english.name} took ${t.regions[FIRST]}, and their disc lies there. Its followers went back to the supply, and nothing can enter the region again.`,
      spots: [{ k: "region", region: FIRST }, { k: "order", region: FIRST }],
    },
    {
      k: "read",
      title: says("Seven to go"),
      text: (t) => `${t.regions.strathclyde} is next, and it is your turn again. Play this game on by yourself, or go on to the second lesson: how a game ends.`,
    },
  ],
};

// ------------------------------------------------------------ lesson 2

const A = "northumbria";
const B = "warwick";
const C = "devon";

/**
 * Near the end of a game: five regions decided, two of them unstable, and the
 * next one tied. The player holds two cards, the computer has played all of
 * its own. Every follower of the game for two is somewhere: 16 of each power.
 */
function endStart(): GameState {
  const empty = { scottish: 0, welsh: 0, english: 0 };
  const hand: CardId[] = ["manoeuvre", "negotiate"];
  return {
    version: 1,
    players: [
      { hand, played: STARTING_HAND.filter((c) => !hand.includes(c)), court: { scottish: 1, welsh: 2, english: 5 } },
      { hand: [], played: [...STARTING_HAND], court: { scottish: 3, welsh: 5, english: 3 } },
    ],
    regions: {
      strathclyde: { followers: { ...empty }, result: "unstable" },
      gwynedd: { followers: { ...empty }, result: "welsh" },
      moray: { followers: { ...empty }, result: "unstable" },
      lancaster: { followers: { ...empty }, result: "welsh" },
      essex: { followers: { ...empty }, result: "english" },
      northumbria: { followers: { scottish: 0, welsh: 2, english: 2 }, result: null },
      warwick: { followers: { scottish: 1, welsh: 1, english: 3 }, result: null },
      devon: { followers: { scottish: 2, welsh: 3, english: 1 }, result: null },
    },
    supply: { scottish: 9, welsh: 3, english: 2 },
    order: ["strathclyde", "gwynedd", "moray", "lancaster", "essex", A, B, C],
    negotiated: [],
    struggle: 5,
    turn: ME,
    passes: 0,
    lastAction: null,
    lastPlayed: [13, 14],
    emptied: [COMPUTER],
    seed: 0,
    result: null,
    events: [],
  };
}

const computerPasses = (title: Words, text: Words): Watch => ({ k: "watch", title, text, reply: { t: "pass", seat: COMPUTER } });

const end: Lesson = {
  id: "end",
  name: "The end of a game",
  about: "The last three struggles: a coronation, and how near an invasion was.",
  start: endStart,
  steps: [
    {
      k: "read",
      title: says("Three struggles left"),
      text: (t) => `This game is nearly over. The ${t.factions.welsh.name} hold two regions and the ${t.factions.english.name} one, and two are unstable: no power had the most followers there.`,
      spots: [{ k: "order" }],
    },
    {
      k: "read",
      title: says("The courts"),
      text: (t) => `You have five ${t.factions.english.name} at court, the computer five ${t.factions.welsh.name}. You win if the ${t.factions.english.name} rule ${t.world}, the computer if the ${t.factions.welsh.name} do.`,
      spots: [
        { k: "court", seat: ME },
        { k: "court", seat: COMPUTER },
      ],
    },
    {
      k: "read",
      title: says("An invasion is near"),
      text: (t) => `With a third unstable region ${t.invader} invade, and the game ends at once. Then the most complete sets win, one follower of each power, and the computer has more of those.`,
      spots: [{ k: "invader" }],
    },
    {
      k: "read",
      title: (t) => `${t.regions[A]} is tied`,
      text: (t) => `${t.regions[A]} is next, with two ${t.factions.english.name} and two ${t.factions.welsh.name}. Decided like this, it is the third unstable region.`,
      spots: [{ k: "region", region: A }],
    },
    {
      k: "play",
      title: (t) => t.cards.manoeuvre.name,
      card: "manoeuvre",
      picks: [piece(A, "welsh"), piece(C, "english")],
      summon: { region: A, faction: "welsh" },
      say: {
        card: (t) => `Break the tie: tap ${t.cards.manoeuvre.name} in your hand. It swaps two followers between regions.`,
        picks: [(t) => `Tap one of the ${t.factions.welsh.name} in ${t.regions[A]}.`, (t) => `Tap the one of the ${t.factions.english.name} in ${t.regions[C]}: they change places.`],
        summon: (t) => `Now summon the last of the ${t.factions.welsh.name} from ${t.regions[A]}.`,
        confirm: (t) => `Only ${t.factions.english.name} are left in ${t.regions[A]}. Press Confirm.`,
      },
    },
    computerPasses(says("The computer passes"), says("It has played all its cards, so it can only pass.")),
    {
      k: "read",
      title: says("Three regions each"),
      text: (t) =>
        `As it stands, ${t.regions[A]} and ${t.regions[B]} go to the ${t.factions.english.name} and ${t.regions[C]} to the ${t.factions.welsh.name}: three regions each. On a tie the power that won a struggle last rules, and ${t.regions[C]} is last.`,
      spots: [
        { k: "order", region: B },
        { k: "order", region: C },
      ],
    },
    {
      k: "play",
      title: (t) => t.cards.negotiate.name,
      card: "negotiate",
      picks: [region(B), region(C), region(B)],
      summon: { region: C, faction: "scottish" },
      say: {
        card: (t) => `Tap ${t.cards.negotiate.name} in your hand: it swaps two regions in the order of the struggles.`,
        picks: [(t) => `Tap ${t.regions[B]}.`, (t) => `Tap ${t.regions[C]}: they change places.`, (t) => `One of the two is marked, and cannot be swapped again. Tap ${t.regions[B]}.`],
        summon: (t) => `Summon one of the ${t.factions.scottish.name} from ${t.regions[C]}: it changes nothing there.`,
        confirm: (t) => `${t.regions[B]} is decided last now. Press Confirm.`,
      },
    },
    computerPasses(says("The computer passes"), says("It can do nothing about it.")),
    {
      k: "pass",
      title: says("Pass"),
      text: (t) => `Nothing is left to change. Press Pass: everyone has passed then, so ${t.regions[A]} is decided.`,
    },
    computerPasses(
      (t) => t.regions[A],
      (t) => `The ${t.factions.english.name} took ${t.regions[A]}. The computer passes again.`,
    ),
    {
      k: "pass",
      title: (t) => t.regions[C],
      text: (t) => `Pass again: ${t.regions[C]} goes to the ${t.factions.welsh.name}.`,
    },
    computerPasses(
      (t) => t.regions[C],
      (t) => `The ${t.factions.welsh.name} hold three regions now, the ${t.factions.english.name} two. The computer passes.`,
    ),
    {
      k: "pass",
      title: says("The last struggle"),
      text: (t) => `Pass once more, for ${t.regions[B]}.`,
    },
    {
      k: "read",
      title: says("A coronation"),
      text: (t) => `Three regions each, and the ${t.factions.english.name} won the last struggle: they rule ${t.world}. You have the most ${t.factions.english.name} at court, so you win.`,
    },
    {
      k: "read",
      title: says("Had it been an invasion"),
      text: (t) => `Had ${t.regions[A]} stayed tied, ${t.invader} would have invaded. Then complete sets win, and the computer has more of them.`,
      figure: "sets",
    },
  ],
};

export const LESSONS: Record<LessonId, Lesson> = { first, end };
export const LESSON_IDS: LessonId[] = ["first", "end"];

/** The lesson of a saved game, and the step it is at. */
export const lessonOf = (saved: Saved): { lesson: Lesson; step: Step; index: number } | null => {
  const t = saved.tutorial;
  const lesson = t && LESSONS[t.lesson];
  return lesson && lesson.steps[t.step] ? { lesson, step: lesson.steps[t.step], index: t.step } : null;
};

/** How many moves were made when this step began: every step but one that is read takes one move. */
export const movesBefore = (lesson: Lesson, step: number) => lesson.steps.slice(0, step).filter((s) => s.k !== "read").length;

/** A lesson from its start, as a game on this device. */
export const startLesson = (id: LessonId, name: string): Saved => ({
  v: 1,
  names: [name, "Computer"],
  computers: [null, "normal"],
  seed: id === "first" ? FIRST_SEED : 0,
  moves: [],
  tutorial: { lesson: id, step: 0, v: LESSONS_VERSION },
});

/** A lesson saved under another script, or at a step it does not have, starts again. */
export function upToDate(saved: Saved): Saved {
  const t = saved.tutorial;
  if (!t) return saved;
  if (!LESSONS[t.lesson]) return { ...saved, tutorial: undefined };
  const fits = t.v === LESSONS_VERSION && Number.isInteger(t.step) && t.step >= 0 && t.step < LESSONS[t.lesson].steps.length && saved.moves.length >= movesBefore(LESSONS[t.lesson], t.step);
  return fits ? saved : { ...saved, moves: [], tutorial: { lesson: t.lesson, step: 0, v: LESSONS_VERSION } };
}

const at = (saved: Saved, step: number): Saved => ({ ...saved, tutorial: { ...saved.tutorial!, step } });

/** After a move of the player or the computer: the step that asked for it is done. */
export function afterMove(saved: Saved): Saved {
  const now = lessonOf(saved);
  if (!now || now.step.k === "read") return saved;
  return saved.moves.length > movesBefore(now.lesson, now.index) && now.index + 1 < now.lesson.steps.length ? at(saved, now.index + 1) : saved;
}

/** The step "Back" goes to: the one before, past the computer's turns. Null at the start. */
export function stepBefore(lesson: Lesson, step: number): number | null {
  for (let i = step - 1; i >= 0; i--) if (lesson.steps[i].k !== "watch") return i;
  return null;
}

/** To another step of the lesson: the game as it stood when that step began. */
export function goToStep(saved: Saved, step: number): Saved {
  const lesson = LESSONS[saved.tutorial!.lesson];
  return { ...at(saved, step), moves: saved.moves.slice(0, movesBefore(lesson, step)) };
}

/** The same game without its lesson: the player goes on alone against the computer. */
export const playOn = (saved: Saved): Saved => ({ ...saved, tutorial: undefined });

// ------------------------------------------------------------ what a step asks for

/** How far the player is with the card of a "play" step. */
export type Stage = { at: "card" } | { at: "pick"; n: number } | { at: "summon" } | { at: "confirm" };

export function stageOf(step: Play, sel: { picks: Pick[]; summon: Summon | null } | null): Stage {
  if (!sel) return { at: "card" };
  if (sel.picks.length < step.picks.length) return { at: "pick", n: sel.picks.length };
  return sel.summon ? { at: "confirm" } : { at: "summon" };
}

/** The one thing the step lets the player tap now: a region for the follower of a card, a region, or a follower on the map. */
export function tapOf(step: Step, sel: { picks: Pick[]; summon: Summon | null } | null): Pick | null {
  if (step.k !== "play") return null;
  const stage = stageOf(step, sel);
  return stage.at === "pick" ? step.picks[stage.n] : stage.at === "summon" ? { k: "piece", ...step.summon } : null;
}

/** The words of a step as the player stands in it, and what they point at. */
export interface Said {
  title: string;
  text: string;
  spots: Spot[];
  /**
   * Where the words stand. "card": the guide's card, in the place of the hand.
   * "above": the same card above the hand, when the step is about the hand.
   * "prompt": beside the card that is being played, where the game asks its own questions.
   */
  at: "card" | "above" | "prompt";
}

export function wordsOf(step: Step, sel: { picks: Pick[]; summon: Summon | null } | null, theme: Theme): Said {
  const title = step.title(theme);
  if (step.k === "read") return { title, text: step.text(theme), spots: step.spots ?? [], at: step.spots?.some((s) => s.k === "hand") ? "above" : "card" };
  if (step.k === "pass") return { title, text: step.text(theme), spots: [{ k: "pass" }], at: "card" };
  if (step.k === "watch") return { title, text: step.text(theme), spots: [], at: "card" };
  const stage = stageOf(step, sel);
  if (stage.at === "card") return { title, text: step.say.card(theme), spots: [{ k: "card", card: step.card }], at: "above" };
  if (stage.at === "pick") return { title, text: step.say.picks[stage.n](theme), spots: [], at: "prompt" };
  if (stage.at === "summon") return { title, text: step.say.summon(theme), spots: [], at: "prompt" };
  return { title, text: step.say.confirm(theme), spots: [{ k: "confirm" }], at: "prompt" };
}

// ------------------------------------------------------------ which lessons were finished

const DONE_KEY = "emperor:lessons";

export function lessonsDone(): LessonId[] {
  try {
    const done = JSON.parse(localStorage.getItem(DONE_KEY) ?? "[]");
    return Array.isArray(done) ? LESSON_IDS.filter((id) => done.includes(id)) : [];
  } catch {
    return [];
  }
}

export function markDone(id: LessonId) {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...new Set([...lessonsDone(), id])]));
  } catch {
    /* no storage: the lessons are offered again next time */
  }
}
