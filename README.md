# The Emperor is Dead

The Emperor is dead, and the Fremen, the Harkonnen and the Atreides fight over Arrakis and the empty throne. A game for 2 to 4 players, with the rules of the board game The King is Dead: on one device, against the computer and online with friends.

This is a fan's project. It is not an official edition, and it is not affiliated with, endorsed or sponsored by Osprey Games or the designer of The King is Dead, Peer Sylvester, nor with the owners of Dune.

## Playing

The game is played by 2 to 4 players on one device: people passing it round, the computer, or both. Playing online comes next.

The computer (`src/game/ai/ai.ts`) has three levels. It takes every move the rules allow and plays the one that leaves the board it likes best; the hard level goes by how the game would end if nobody played another card, and also looks at the next player's answer. A card in hand counts as the follower it will summon and a little more, for one card per struggle still to come, so the computer keeps cards for later struggles. In 30 games for two, hard beat normal 26 times and normal beat easy 27 times. After the first struggle hard still held about 7 of its 8 cards, normal 4 and easy 2.

```sh
yarn install
yarn dev            # the game at http://localhost:5173/emperor-is-dead/
yarn build          # the site, in dist/
yarn test:browser   # after a build: whole games played in Chrome, on a phone and a computer
yarn trial          # the trial version: the game opened at a moment, /emperor-is-dead/trial/?at=middle
yarn shots          # screenshots of the trial version on phones and a computer
```

Every follower is a wooden piece with a place of its own in its region (`map/places.ts`, `play/scene.ts`): it stays where it lies, comes from the card that is played and goes to the court of whoever summons it.

A card is played one tap at a time (`src/game/play/picks.ts`): the screen only offers what leads to a move the rules have. A game is kept on the device as its start and its moves (`saved.ts`), so History can show every position: a timeline to drag through, and a log of every move under its power struggle (`History.tsx`, `play/story.ts`).

## The rules engine

`src/game/engine/` holds the rules of the basic game as plain TypeScript functions, without screen or network:

- `data.ts`: regions, borders, factions and cards.
- `engine.ts`: `newGame` sets up, `effectsOf` lists every legal way to carry out a card, `applyMove` makes a move and resolves struggles and the end of the game.

A player's whole turn is one move: a card with its choices and the follower summoned, or a pass. Nothing is random after the setup.

```sh
yarn install
yarn test       # a test for each rule, and 10,000 random games
yarn typecheck
```

### Where the rules leave something open

- A tie that no tiebreaker decides is a shared win.
- When two factions have no region at all at a coronation, neither is the second most powerful, and that tiebreaker is skipped.
- Only another action lifts the ban on undoing a Manoeuvre or an Outmanoeuvre; a pass or a power struggle does not. Swapping like for like changes nothing, so there is nothing to undo.
- Summoning is skipped when no region holds a follower.

## The map and the names

The rules use their own ids for the regions and factions (`moray`, `scottish`). What they are called and how they look is a theme: `src/game/themes/dune.ts`. The title of the game stands only there.

| In the rules | On Arrakis | | In the rules | On Arrakis |
| --- | --- | --- | --- | --- |
| `moray` | Sietch Tabr | | `gwynedd` | Carthag |
| `strathclyde` | The Great Flat | | `warwick` | Imperial Basin |
| `lancaster` | Hagga Basin | | `essex` | Arrakeen |
| `northumbria` | Wind Pass | | `devon` | Shield Wall |

The Fremen are `scottish`, the Harkonnen `welsh` and the Atreides `english`. An invasion comes from the Great Houses.

The map (`src/game/map/`) is drawn in code, contour lines and all, from a plan of corners and lines, so it stays sharp at any zoom. A test checks that it has exactly the borders of the rules. `Board.tsx` puts the names and the pieces on it.
