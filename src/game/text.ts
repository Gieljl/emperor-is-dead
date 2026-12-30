// What the game says in words: what a card did, what is asked, who won.

import { CardId, FACTIONS, Faction, RegionId } from "./engine/data";
import { Count, Effect, GameEvent, GameState, RegionResult, Result, contested } from "./engine/engine";
import { Pick, onCard, putTogether } from "./play/picks";
import { Theme } from "./themes/theme";

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const a = (word: string) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

export function effectText(theme: Theme, e: Effect): string {
  const f = (x: Faction) => theme.factions[x].name;
  const r = (x: RegionId) => theme.regions[x];
  switch (e.t) {
    case "none":
      return "without effect";
    case "place":
      return list(e.put.map((p) => `${p.n} ${f(p.faction)} in ${r(p.region)}`));
    case "negotiate":
      return `${r(e.swap[0])} and ${r(e.swap[1])} change places, ${r(e.disc)} is marked`;
    case "swap":
      return `${a(f(e.give))} from ${r(e.from)} for ${list(e.take.map((t) => a(f(t))))} from ${r(e.to)}`;
  }
}

export const struggleText = (theme: Theme, region: RegionId, result: RegionResult) =>
  result === "unstable" ? `${theme.regions[region]} is unstable: no faction has the most followers there.` : `The ${theme.factions[result].name} take ${theme.regions[region]}.`;

export function eventText(theme: Theme, names: string[], e: GameEvent, s: GameState): string {
  switch (e.t) {
    case "pass":
      return `${names[e.seat]} passes.`;
    case "play":
      return `${names[e.seat]} plays ${theme.cards[e.card].name}: ${effectText(theme, e.effect)}.`;
    case "summon":
      return `${names[e.seat]} summons ${a(theme.factions[e.faction].name)} from ${theme.regions[e.region]}.`;
    case "struggle":
      return `Power struggle. ${struggleText(theme, e.region, e.result)}`;
    case "end":
      return resultText(theme, names, s, e.result);
  }
}

/** Who would win a region as it stands, in a few words. */
export function leaderText(theme: Theme, followers: Count): string {
  const most = Math.max(...FACTIONS.map((f) => followers[f]));
  const top = FACTIONS.filter((f) => followers[f] === most);
  if (most === 0) return "nobody is there, so it would become unstable";
  return top.length > 1 ? `${list(top.map((f) => theme.factions[f].name))} are tied, so it would become unstable` : `the ${theme.factions[top[0]].name} would take it`;
}

/** What decided the game, in one or two sentences. */
export function resultText(theme: Theme, names: string[], s: GameState, result: Result): string {
  const who = list(result.winners.map((w) => names[w]));
  const win = result.winners.length > 1 ? "win" : "wins";
  const team = s.players.length === 4;
  if (result.by === "invasion") {
    const lead = `Three regions are unstable, and ${theme.invader} invade.`;
    if (result.decidedBy === "sets") return `${lead} ${who} ${win} with the most complete sets of followers.`;
    if (result.decidedBy === "lastPlayed") return `${lead} The complete sets are tied: ${who} ${win}, having played a card last.`;
    return `${lead} The complete sets are tied and nobody played a card: ${who} share the win.`;
  }
  const [first, second] = result.ranking!.map((f) => theme.factions[f].name);
  const lead = `The ${first} hold ${theme.world}.`;
  const crowned = team ? `${who} take ${theme.throne}` : `${who} ${result.winners.length > 1 ? "take" : "takes"} ${theme.throne}`;
  if (result.decidedBy === "followers") return `${lead} ${crowned}, with the most ${first} at court.`;
  if (result.decidedBy === "secondFaction") return `${lead} The ${first} at court are tied: ${crowned}, with the most ${second}.`;
  if (result.decidedBy === "firstEmpty") return `${lead} The courts are tied: ${crowned}, having played every card first.`;
  return `${lead} The courts are tied and nothing breaks the tie: ${who} share the win.`;
}

/** What the player is asked to do next while playing a card. */
export function promptText(theme: Theme, s: GameState, card: CardId, chosen: Pick[], choices: Pick[], held?: Faction): string {
  const n = chosen.length;
  if (held) {
    // The followers of the card lie on it: one is taken up, and the others can be taken up instead.
    const others = onCard(s, card, chosen).length > 1;
    return `Choose a region for ${putTogether(s, card, held)} ${theme.factions[held].name}${others ? ", or take up another follower from the card" : ""}.`;
  }
  if (card === "negotiate") return ["Choose a region to move in the order of the struggles.", "Choose the region it changes places with.", "Choose which of the two is marked."][n];
  if (card === "manoeuvre") return n === 0 ? "Choose a follower to move." : "Choose a follower in another region to swap it with.";
  if (n === 0) return "Choose the follower that goes alone.";
  if (n === 1) return choices.length && new Set(choices.map((c) => c.region)).size > 1 ? "Choose a follower in a bordering region." : "Choose a follower in the bordering region.";
  return "Choose a second follower in that region.";
}

/** Where the next power struggle will be, for the status bar. */
export const nextStruggleText = (theme: Theme, s: GameState) => {
  const r = contested(s);
  return r ? `Struggle ${s.struggle + 1} of 8: ${theme.regions[r]}` : "";
};
