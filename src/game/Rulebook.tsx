import * as React from "react";
import { CardFace } from "./Cards";
import { CARDS, FACTIONS, HOME } from "./engine/data";
import { Modal } from "./Modal";
import { PieceIcon, ResultDisc, Sign, SignName } from "./pieces";
import { Theme } from "./themes/theme";

/** The chapters of the rulebook, in the order they are read. */
const CHAPTERS = [
  { id: "goal", name: "The goal", sign: "flag" },
  { id: "turn", name: "Your turn", sign: "play" },
  { id: "cards", name: "The cards", sign: "cards" },
  { id: "struggles", name: "Struggles", sign: "timeline" },
  { id: "end", name: "The end", sign: "pass" },
  { id: "screen", name: "The screen", sign: "device" },
] as const satisfies readonly { id: string; name: string; sign: SignName }[];
export type Chapter = (typeof CHAPTERS)[number]["id"];

/** Every button of the game with a sign, and what it does. */
const BUTTONS: [SignName, string, string][] = [
  ["menu", "Menu", "The rulebook, Settings, a move taken back, and the way back to your games."],
  ["history", "History", "The map shows an earlier moment of the game. The arrows under it go from move to move."],
  ["timeline", "Timeline", "In History: the whole game on one line, a mark for every move and every struggle."],
  ["log", "Log", "In History: every move in words, beside or under the map."],
  ["plus", "Nearer", "Brings the map nearer. Two fingers do the same."],
  ["minus", "Further", "Moves the map away."],
  ["whole", "Whole map", "Puts the whole map back in view."],
  ["home", "Homepage", "From the start of a game back to the homepage."],
  ["book", "Rulebook", "These rules."],
  ["learn", "Tutorial", "Two short lessons, played on the map itself."],
  ["gear", "Settings", "The theme, animations, your name online, notifications and the Home Screen."],
  ["games", "In progress", "Your games on this device and online. A tap goes on with one."],
  ["device", "This device", "A new game here: against the computer, or with people who take turns."],
  ["online", "Online", "A new game with friends who get a link, or with anyone from the waiting room."],
  ["undo", "Take back", "On this device: back to before your last move."],
  ["chat", "Chat", "Online, on the map: talk with the others at the table. A dot on it tells of something new."],
  ["handover", "Another device", "Online: a link that moves your seat to another device."],
  ["flag", "Resign", "Online: give up the game. It cannot be undone."],
];

/** The rules in our own words, with the names of the theme, shown with the pieces of the game. */
export function Rulebook({ theme, first, onClose }: { theme: Theme; first?: Chapter; onClose: () => void }) {
  const [at, setAt] = React.useState<Chapter>(first ?? "goal");
  const f = FACTIONS.map((x) => theme.factions[x].name);
  const page = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    page.current?.closest(".popup-body")?.scrollTo?.(0, 0);
  }, [at]);
  const next = CHAPTERS[CHAPTERS.findIndex((c) => c.id === at) + 1];
  return (
    <Modal title="Rulebook" onClose={onClose} wide>
      <div className="tabs tabs-many" role="tablist" aria-label="Chapters">
        {CHAPTERS.map((c) => (
          <button key={c.id} role="tab" aria-selected={at === c.id} className={at === c.id ? "tab tab-on" : "tab"} onClick={() => setAt(c.id)} data-chapter={c.id}>
            <Sign name={c.sign} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      <div className="rules" ref={page} data-rules-page={at}>
        {at === "goal" && (
          <>
            <p>
              Three factions fight over the eight regions of {theme.world}: the {f[0]}, the {f[1]} and the {f[2]}. You do not lead one of them. You win by having the most followers at your court of the faction that ends up holding the most regions.
            </p>
            <p className="rules-pieces">
              {FACTIONS.map((x) => (
                <span key={x}>
                  <PieceIcon theme={theme} faction={x} size={22} /> {theme.factions[x].name}, at home in {theme.regions[HOME[x]]}
                </span>
              ))}
            </p>
            <p>The followers are the wooden pieces on the map. Those at your court stand beside your name, a number for each faction.</p>
          </>
        )}
        {at === "turn" && (
          <>
            <p>Play one card, or pass. You have eight cards for the whole game, and a card played is gone.</p>
            <p>
              After playing a card you must summon a follower: take any one follower from any region to your court. That strengthens your claim on its faction, and weakens that faction on the map.
            </p>
            <p>A card does as much as it can. You may play a card that can do nothing, and you still summon a follower.</p>
            <p>Passing is not final: when your turn comes again, you may play a card after all.</p>
          </>
        )}
        {at === "cards" && (
          <>
            <ul className="rules-cards">
              {[...new Set(CARDS)].map((c) => (
                <li key={c}>
                  <span className="card">
                    <CardFace theme={theme} card={c} />
                  </span>
                  <p>
                    <strong>
                      {theme.cards[c].name}
                      {c === "assemble" && " (two copies)"}
                    </strong>
                    {theme.cards[c].text}
                  </p>
                </li>
              ))}
            </ul>
            <p>Nothing can be placed in or moved into a decided region. A {theme.cards.manoeuvre.name} or {theme.cards.outmanoeuvre.name} cannot simply undo the same card of the player before, unless another card was played in between.</p>
          </>
        )}
        {at === "struggles" && (
          <>
            <p>When all players pass one after another, the next region in the order is decided. The numbers beside the map show that order.</p>
            <ul className="rules-list">
              <li>
                <ResultDisc theme={theme} result={FACTIONS[0]} size={28} />
                <span>The faction with the most followers there takes control, and its disc lies on the region.</span>
              </li>
              <li>
                <ResultDisc theme={theme} result="unstable" size={28} />
                <span>On a tie, or with nobody there, the region becomes unstable.</span>
              </li>
            </ul>
            <p>Either way its followers go back to the supply, and nothing can enter the region again.</p>
          </>
        )}
        {at === "end" && (
          <>
            <p>
              <strong>Coronation.</strong> After the eighth struggle, the faction with the most regions is the most powerful; on a tie, the one that won a struggle last. The player with the most followers of that faction wins. Tied? Then the most followers of the second faction, and then whoever played all their cards first.
            </p>
            <p>
              <strong>Invasion.</strong> With a third unstable region, {theme.invader} invade at once. Then the player with the most complete sets wins: one follower of each faction is a set. Tied? Then whoever played a card last.
            </p>
            <p className="rules-set" aria-hidden="true">
              {FACTIONS.map((x) => (
                <PieceIcon key={x} theme={theme} faction={x} size={28} />
              ))}
              <span>one complete set</span>
            </p>
            <p>
              <strong>Four players</strong> play in two teams. At an invasion a team counts its followers together. At a coronation each player counts alone, and the winner&apos;s teammate wins too.
            </p>
            <p>
              <strong>Where the rules are silent.</strong> A tie that nothing breaks is a shared win. With no follower left on the map, summoning is skipped.
            </p>
          </>
        )}
        {at === "screen" && (
          <ul className="rules-list" data-button-guide>
            {BUTTONS.map(([sign, name, text]) => (
              <li key={sign}>
                <span className="rules-sign">
                  <Sign name={sign} />
                </span>
                <span>
                  <strong>{name}</strong>
                  {text}
                </span>
              </li>
            ))}
          </ul>
        )}
        {next && (
          <div className="row">
            <button className="btn btn-sign" onClick={() => setAt(next.id)} data-next-chapter>
              {next.name} <Sign name="next" />
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
