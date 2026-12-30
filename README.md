# The Emperor is Dead

The Emperor is dead, and the Fremen, the Harkonnen and the Atreides fight over Arrakis and the empty throne. A game for 2 to 4 players, with the rules of the board game The King is Dead: on one device, against the computer and online with friends.

This is a fan's project. It is not an official edition, and it is not affiliated with, endorsed or sponsored by Osprey Games or the designer of The King is Dead, Peer Sylvester, nor with the owners of Dune.

## Playing

The game is played by 2 to 4 players on one device: people passing it round, the computer, or both. Two to four can also play online, each on their own device (see Online).

The computer (`src/game/ai/ai.ts`) has three levels. It takes every move the rules allow and plays the one that leaves the board it likes best; the hard level goes by how the game would end if nobody played another card, and also looks at the next player's answer. A card in hand counts as the follower it will summon and a little more, for one card per struggle still to come, and for more the fewer cards are left for those struggles. How the game would end as the board stands counts for little at the start and for more with every struggle. So the computer neither answers card with card until its hand is gone, nor keeps every card to the end: in games of a level against itself for two, it played one or two cards in the first struggle and about one in each after it, and hard kept two or three for the last. In games for two, hard beat normal 33 times in 40 and normal beat easy 77 times in 100.

```sh
yarn install
yarn dev            # the game at http://localhost:5173/emperor-is-dead/
yarn build          # the site, in dist/
yarn test:browser   # after a build: whole games played in Chrome, on a phone and a computer
yarn test:online    # browsers play whole online games against the server on this machine
yarn trial          # the trial version: the game opened at a moment, /emperor-is-dead/trial/?at=middle
yarn shots          # screenshots of the trial version on phones and a computer
```

Every follower is a wooden piece with a place of its own in its region (`map/places.ts`, `play/scene.ts`): it stays where it lies, comes from the card that is played and goes to the court of whoever summons it.

The tutorial (`src/game/tutorial/`) is two short lessons on the real table: your first turns, and the end of a game. Each has a fixed start and a computer that plays what the lesson has written for it (`lessons.ts`); a guide's card in the place of the hand tells one step at a time, and only what the step asks for can be tapped. Someone who never finished a lesson gets it as the main button at the start.

A card is played one tap at a time (`src/game/play/picks.ts`): the screen only offers what leads to a move the rules have. A game is kept on the device as its start and its moves (`saved.ts`), so History can show every position. A button on the map opens it: the map shows a moment of the game, with the move between two arrows under it. Two more buttons on the map turn on a timeline to drag through and a log of every move under its power struggle (`History.tsx`, `play/story.ts`).

The game has two themes (`src/game/themes/`), chosen in Settings and kept on the device: Arrakis, and Vesper, a setting of our own in which the guilds of a colony moon want the seat of its dead Warden. A theme gives the names of the game, the world, the regions, the factions and the cards; the rules and a game that is kept know nothing of it, so a game that is going on takes the new names at once, and online each player sees their own.

What an update brought stands under What's new (`src/game/whatsNew.ts`, `WhatsNew.tsx`): a player who was here before sees it once when the game opens, and anyone reads it again in Settings.

## Online

Two to four players, each on their own device. Whoever starts a game gets a link to send; a friend opens it, gives a name and joins, and the game starts when it is full. Nobody has an account: each seat has a secret key that stays in the player's browser (`src/game/online.ts`, `Online.tsx`).

- **The waiting room.** A game can also be opened to anyone: it stands in the waiting room until it is full, where players without a link find it (`server/src/waitingRoom.ts`).
- **Two paces.** In one sitting: 10 minutes for each turn. Over days: 24 hours. Whoever runs out of time loses.
- **Passing on.** A player can pass until someone plays a card or the region is decided; the server then passes for them. It also passes for a player without cards.
- **The end.** By the rules, by resigning, or on time. With three or four, a player who resigns or runs out of time passes from then on and cannot win, and the others play on; the game ends when one is left. The computer does not take the seat over: its move takes more time than a Worker gets on Cloudflare's free plan.
- **Chat.** For the whole table, in the menu; a mark on the menu button says there is something new.
- **A rematch.** After the game one player asks, and the others join from the end of the old game or from their list.
- **Another device.** The menu gives a link that moves the seat: it works once, and the old device is out of the game.
- **Notifications.** A device that has them turned on is told when it is the player's turn, when an hour is left, and of a chat line or a rematch (`public/sw.js`, `server/src/webpush.ts`). Not while the game is on screen.

The server (`server/`) is a Cloudflare Worker with one Durable Object per game. It keeps a game as its start and its moves, as a device does, and checks every move with the same rules engine. The rules of online play are plain functions in `server/src/match.ts`, tested without a network; `yarn test:online` then plays through the real worker: two with a link, and three who meet in the waiting room, chat, move a seat and play a rematch.

```sh
cd server && yarn install
yarn dev        # the server at http://localhost:8787
```

Then start the app against it: `VITE_ONLINE_SERVER=http://localhost:8787 yarn dev`, and open it in two browsers.

To put the server online (once):

1. Add the repository secrets `CLOUDFLARE_API_TOKEN` (a token that may edit Workers) and `CLOUDFLARE_ACCOUNT_ID`. The workflow `server.yml` then deploys the worker on every change to `server/` or the rules on main; without them it does nothing.
2. For notifications: run `yarn vapid-keys` in `server/` and add the two keys as the repository secrets `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. The workflow stores them on the worker; without them the game plays, and tells nobody.
3. Add the repository variable `ONLINE_SERVER_URL` with the worker's address (`https://emperor-is-dead.<account>.workers.dev`) and deploy the site again: the address is read when the site is built. Without it the game does not offer online play.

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
