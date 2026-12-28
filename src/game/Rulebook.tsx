import * as React from "react";
import { CARDS, FACTIONS, HOME } from "./engine/data";
import { Modal } from "./Modal";
import { PieceIcon } from "./pieces";
import { Theme } from "./themes/theme";

/** The rules in our own words, with the names of the theme. */
export function Rulebook({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  const f = FACTIONS.map((x) => theme.factions[x].name);
  return (
    <Modal title="How to play" onClose={onClose} wide>
      <div className="rules">
        <h3>The goal</h3>
        <p>
          Three factions fight over the eight regions of Arrakis: the {f[0]}, the {f[1]} and the {f[2]}. You do not lead one of them. You win by having the most followers at your court of the faction that ends up holding the most regions.
        </p>
        <p className="rules-pieces">
          {FACTIONS.map((x) => (
            <span key={x}>
              <PieceIcon theme={theme} faction={x} size={22} /> {theme.factions[x].name}, at home in {theme.regions[HOME[x]]}
            </span>
          ))}
        </p>

        <h3>Your turn</h3>
        <p>Play one card, or pass. You have eight cards for the whole game, and a card played is gone.</p>
        <p>
          After playing a card you must summon a follower: take any one follower from any region to your court. That strengthens your claim on its faction, and weakens that faction on the map.
        </p>
        <p>A card does as much as it can. You may play a card that can do nothing, and you still summon a follower.</p>

        <h3>Power struggles</h3>
        <p>
          When all players pass one after another, the next region in the order is decided. The faction with the most followers there takes control. On a tie, or with nobody there, the region becomes unstable. Its followers go back to the supply, and nothing can enter the region again.
        </p>
        <p>Passing is not final: when your turn comes again, you may play a card after all.</p>

        <h3>The end</h3>
        <p>
          <strong>Coronation.</strong> After the eighth struggle, the faction with the most regions is the most powerful; on a tie, the one that won a struggle last. The player with the most followers of that faction wins. Tied? Then the most followers of the second faction, and then whoever played all their cards first.
        </p>
        <p>
          <strong>Invasion.</strong> With a third unstable region, {theme.invader} invade at once. Then the player with the most complete sets wins: one follower of each faction is a set. Tied? Then whoever played a card last.
        </p>
        <p>
          <strong>Four players</strong> play in two teams. At an invasion a team counts its followers together. At a coronation each player counts alone, and the winner&apos;s teammate wins too.
        </p>

        <h3>The cards</h3>
        <dl>
          {[...new Set(CARDS)].map((c) => (
            <React.Fragment key={c}>
              <dt>
                {theme.cards[c].name}
                {c === "assemble" && " (two copies)"}
              </dt>
              <dd>{theme.cards[c].text}</dd>
            </React.Fragment>
          ))}
        </dl>
        <p>Nothing can be placed in or moved into a decided region. A Manoeuvre or Outmanoeuvre cannot simply undo the same card of the player before, unless another card was played in between.</p>

        <h3>Where the rules are silent</h3>
        <p>A tie that nothing breaks is a shared win. With no follower left on the map, summoning is skipped.</p>
      </div>
    </Modal>
  );
}
