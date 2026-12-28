# The Emperor is Dead

The Emperor is dead, and the Fremen, the Harkonnen and the Atreides fight over Arrakis and the empty throne. A game for 2 to 4 players, with the rules of the board game The King is Dead: on one device, against the computer and online with friends.

This is a fan's project. It is not an official edition, and it is not affiliated with, endorsed or sponsored by Osprey Games or the designer of The King is Dead, Peer Sylvester, nor with the owners of Dune.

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

The map (`src/game/map/`) is drawn in code, contour lines and all, from a plan of corners and lines, so it stays sharp at any zoom. A test checks that it has exactly the borders of the rules. `yarn map` draws it into `map/`, empty and with pieces.
