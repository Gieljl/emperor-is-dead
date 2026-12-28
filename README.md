# The King is Dead: Third Edition

*Working title.* A digital version of a board game about a struggle for power in medieval Britain, for 2 to 4 players: on one device, against the computer and online with friends.

This is a fan's project. It is not an official edition, and it is not affiliated with, endorsed or sponsored by Osprey Games or the designer of The King is Dead, Peer Sylvester.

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
