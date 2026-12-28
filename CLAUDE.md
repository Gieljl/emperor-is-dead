# Notes for Claude

- The rules live only in `src/game/engine/`, as pure functions. The screen, the server and the computer choose from `effectsOf`; none of them works out a rule itself.
- Every rule and every special case has a test. A new answer to something the rulebook leaves open also goes in the list in `README.md`.
- The name of the game and of everything in it stands only in the theme (`src/game/themes/`). The rules keep their own ids.
- This repository is public. Never add the publisher's rulebook, its text or its art, nor pictures or logos from the Dune films, games or books: drawings and wording are our own.
- No emoji on the screen: signs are drawn (`pieces.tsx`). Colours and sizes have a name in `src/style/tokens.css`.
- A change to the screen is played in Chrome before it ships: `yarn build && yarn test:browser --shots`, and look at `shots/`. It must fit a phone of 320 px wide, a phone on its side and a computer.
- A game on a device (`emperor:v1`, see `saved.ts`) must still open after an update: it is replayed from its moves, so a change to the rules or to a `Move` needs a way to read the old ones.
- An online game is kept on the server the same way, as its start and its moves (`server/src/match.ts`), and a device remembers its games in `emperor:online`: both must still open after an update. What the server stores more goes through `upgradeMatch`.
- The rules of online play (invites, clocks, passing on) are plain functions in `server/src/match.ts` with a test each; `worker.ts` only stores and sends. A change there is played by two browsers: `yarn test:online`.
