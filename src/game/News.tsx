import * as React from "react";
import { Faction, RegionId } from "./engine/data";
import { Effect, GameEvent } from "./engine/engine";
import { PieceIcon, ResultDisc } from "./pieces";
import { struggleText } from "./text";
import { Theme } from "./themes/theme";

// What the last move did, told with the signs of the game: the pieces that moved. A card is
// named, without a picture (the owner's choice, 28 December 2026). Each sign stands for a word,
// which is still there to be read aloud (text.ts has the same sentences in words only).

const a = (word: string) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

/** Parts of a sentence with commas between them and "and" before the last. */
function listed(parts: React.ReactNode[]): React.ReactNode {
  return parts.map((p, i) => (
    <React.Fragment key={i}>
      {i > 0 && (i === parts.length - 1 ? " and " : ", ")}
      {p}
    </React.Fragment>
  ));
}

/** How a move is told with this theme's names and pieces: what a card did, and a whole event. */
function teller(theme: Theme, names: string[]) {
  const r = (x: RegionId) => theme.regions[x];
  /** A follower: its piece, for its name said in `words`. */
  const piece = (f: Faction, words = theme.factions[f].name) => (
    <>
      <PieceIcon theme={theme} faction={f} size={16} />
      <span className="sr">{words}</span>
    </>
  );
  const one = (f: Faction) => piece(f, a(theme.factions[f].name));
  const did = (e: Effect): React.ReactNode => {
    switch (e.t) {
      case "none":
        return "without effect";
      case "place":
        return listed(
          e.put.map((p) => (
            <>
              {p.n} {piece(p.faction)} in {r(p.region)}
            </>
          )),
        );
      case "negotiate":
        return `${r(e.swap[0])} and ${r(e.swap[1])} change places, ${r(e.disc)} is marked`;
      case "swap":
        return (
          <>
            {one(e.give)} from {r(e.from)} for {listed(e.take.map(one))} from {r(e.to)}
          </>
        );
    }
  };
  const told = (e: GameEvent): React.ReactNode => {
    switch (e.t) {
      case "pass":
        return `${names[e.seat]} passes.`;
      case "play":
        return (
          <>
            {names[e.seat]} plays {theme.cards[e.card].name}: {did(e.effect)}.
          </>
        );
      case "summon":
        return (
          <>
            {names[e.seat]} summons {one(e.faction)} from {r(e.region)}.
          </>
        );
      case "struggle":
        return (
          <>
            <ResultDisc theme={theme} result={e.result} size={16} /> Power struggle. {struggleText(theme, e.region, e.result)}
          </>
        );
      case "end":
        return null;
    }
  };
  return { did, told, one, r };
}

/** What a card did, without who played it: the log of History has that beside it. */
export function Did({ theme, effect, summon }: { theme: Theme; effect?: Effect; summon?: { region: RegionId; faction: Faction } }) {
  const { did, one, r } = teller(theme, []);
  return (
    <>
      {effect && <small>{did(effect)}</small>}
      {summon && (
        <small>
          {one(summon.faction)} from {r(summon.region)} to the court
        </small>
      )}
    </>
  );
}

export function News({ theme, names, events }: { theme: Theme; names: string[]; events: GameEvent[] }) {
  const { told } = teller(theme, names);
  return (
    <>
      {events.map((e, i) => (
        <span key={i} className="news-line">
          {told(e)}{" "}
        </span>
      ))}
    </>
  );
}
