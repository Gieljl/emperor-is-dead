# Notes for Claude

- The rules live only in `src/game/engine/`, as pure functions. The screen, the server and the computer choose from `effectsOf`; none of them works out a rule itself.
- Every rule and every special case has a test. A new answer to something the rulebook leaves open also goes in the list in `README.md`.
- The name of the game and of everything in it stands only in the theme (`src/game/themes/`). The rules keep their own ids. There is more than one theme (`themes.ts`), chosen in Settings: a sentence on screen takes every name from the theme it is given, the world's too.
- This repository is public. Never add the publisher's rulebook, its text or its art, nor pictures or logos from the Dune films, games or books: drawings and wording are our own.
- No emoji on the screen: signs are drawn (`pieces.tsx`). Colours and sizes have a name in `src/style/tokens.css`.
- A change to the screen is played in Chrome before it ships: `yarn build && yarn test:browser --shots`, and look at `shots/`. It must fit a phone of 320 px wide, a phone on its side and a computer.
- A game on a device (`emperor:v1`, see `saved.ts`) must still open after an update: it is replayed from its moves, so a change to the rules or to a `Move` needs a way to read the old ones.
- An online game is kept on the server the same way, as its start and its moves (`server/src/match.ts`), and a device remembers its games in `emperor:online`: both must still open after an update. What the server stores more goes through `upgradeMatch`.
- The rules of online play (invites, clocks, passing on, leaving, chat, rematch, another device, notifications) are plain functions in `server/src/match.ts` and `waitingRoom.ts` with a test each; `worker.ts` only stores and sends. A change there is played by browsers: `yarn test:online`.
- The server never runs the computer opponent: a Worker on the free plan has no time for it. A seat that leaves a game for three or four passes from then on.
- A notification has no name of the publisher's game in it, and `public/sw.js` only shows notifications: it keeps no files, so it cannot hold back an update.
- The tutorial's lessons (`src/game/tutorial/lessons.ts`) are played through by `lessons.test.ts` and, in Chrome, by `yarn test:browser`. A change to a lesson's start, steps or moves raises `LESSONS_VERSION`, so that a lesson kept on a device starts again instead of going on in a game it no longer fits. Its words take every name from the theme, and stay short: beside a card that is played there is room for 80 letters on a small phone.

## How the game looks

Lessons from Mordaunted, the owner's other game, where each of these went wrong once. Do not go back on them without asking.

- **Nothing that looks machine-made.** No emoji or characters a phone may draw as one, no glow, glass or gradient for decoration, no row of cards with an icon, a heading and a sentence, no chips or badges for explanations, no filler text. Every part belongs to one board game on a table.
- **The map gets the room.** Nothing new takes height from it on a phone. While a card is played, the hand makes way for it. Behind the card taken up the table is dark from edge to edge, so a map that is zoomed in ends on one line.
- **Pieces are things.** A follower is a wooden piece that lies in its region, not a number. What moves is seen moving: from the card to the map, from region to region, to a court. A follower on its way between the map and the card, a court or the supply is drawn over everything (`.flights` in `Board.tsx`): in the map itself it started out of sight under the card, which the owner saw on 29 December 2026. One taken back goes to the place on the card that it left.
- **One main button per screen** (`.btn-main`). Red is only for what cannot be undone (`.btn-danger`), and for the faction that has it.
- **A popup stops the game** (`Modal.tsx`): the title on the left, the cross on the right, no Close button beside it. The end of a game is no popup: it takes the place of the hand, so the map stays in view.
- **An explanation is one plain sentence** on a line of its own, and none where the name says enough. The rulebook has the rest.
- **On the map a dashed edge can be chosen, a solid one is chosen.** The owner chose on 28 December 2026 how it shows (`Board.tsx`):
  - What cannot be chosen is dark. What can has come up off the board, with its shadow beside it.
  - A region that can be chosen has a dashed line in the colour of the spice (`--sand`) on a dark band inside its edge, going slowly round. No black and white line.
  - A follower that can be chosen has no ring round it: it hangs over the board and sways a little, and the others are dark.
  - A tap on a follower chooses it at once. A tap on its region brings the region near, large; a tap beside it puts the whole map back.
  - The follower chosen for the court stays in its region until Confirm, held up and larger, with the others dark. A chosen follower has a pale edge in its own shape and no ring under it, drawn as a line (`edge` in `Block`) and not as a CSS filter, which his iPhone did not show: the owner chose this on 29 December 2026 over a white glow and over a light spot. Only after Confirm is it seen going to the court; the owner asked for this on 29 December 2026, after one that left at the tap and was gone behind the card.
- **The supply is no place on the map**: it stands in the corner of the map's view, a piece and a number for each faction, as in a court (`.supply` in `Game.tsx`). The owner chose this on 28 December 2026 over a rock with every follower on it: the map is what you look at. The hand lies side by side and is swiped; no card lies over another.
- **A player's cards stand beside the court as two cards**: one on its back with the number still in the hand, and the last one played face up with the number of the pile on its paper (`Pile` in `Cards.tsx`). The owner chose this on 29 December 2026 over a fan and over words: no number on a tab of its own. A card that is confirmed is seen going to its pile; another player's is shown large beside that court first. A pile counts a card only once it is confirmed.
- **History is a button on the map, as in Mordaunted** (`History.tsx`); the owner asked for this on 28 December 2026, after a first one that he found ugly. The map then shows a moment of the game: a band says so, with the cross that goes back, and the move stands between two arrows under the map. Timeline and Log are two more buttons on the map, both off until the player turns them on. A button on the map has its name under its sign, and one that is on is filled. Online the chat is a button on the map too, beside History, with a dot while something in it was not read; the owner asked for this on 29 December 2026.
- **The hand lies at the bottom edge of the screen, with the court of the one who plays here above it**; the owner asked for this on 28 December 2026. A card taken up rises over that court. The cards run on under the edge itself, as in Mordaunted: only a card's picture and name are in view (`--hand-show`), its bare paper falls off the screen and the map has that height (`--foot-clear` keeps only what is tapped above the line an iPhone draws there).
- **The bar sticks to the top and is not seen through, and the page has no `apple-mobile-web-app-status-bar-style`.** An iPhone (iOS 26 and later) otherwise lays a blur over the top of a game on the Home Screen. It cannot be tried in Chrome: ask the owner to look on his phone.
- **The tutorial takes no room from the map**: its guide is a card in the place of the hand, above the hand where a step is about the hand, and while a card is played its words stand where the game asks its own questions. What a step points at has a line in the colour of the spice between dark edges (`Spotlight.tsx`). It starts from the homepage, where it is the main button until a lesson was finished, and from its sign at the start of a game; a lesson is the game on this device while it lasts.
- **The menus are those of Mordaunted**; the owner asked for this on 28 December 2026. The homepage (`Home.tsx`) is the introduction. Every game starts in `Camp.tsx`, with three tabs: the games in progress (on this device and online), a new game on this device, and online. What starts a game stays in sight at its foot, with one line on what it starts. The rulebook and Settings are popups behind their own buttons, at the start and in the menu of a game. A game on this device waits among the games in progress; a page loaded again opens where it was left.
- **A button that goes somewhere has its sign**: all signs are in `Sign` (`pieces.tsx`), plain lines on a grid of 24. A new button with a sign is explained in the last chapter of the rulebook (`BUTTONS` in `Rulebook.tsx`).
- **Tabs and choices look different.** Tabs (`.tabs`) go to another page, each with its sign over its name, and the open one runs on into the page under it. A choice (`.seg`) sets something and has a line under the chosen one.
- **A setting is a `Setting`** (`Settings.tsx`): its sign and name on the left, the choice on the right, and one sentence where the name does not say enough.
- **The news of the last move goes away by itself**; the owner asked for this on 29 December 2026. Each action has a message of its own: alone it stays five seconds (`NEWS_STAYS` in `Game.tsx`), and where a move did more (a card, a follower to the court, a region decided) they come one after the other (`NEWS_EACH`). A move is looked at again in History, which shows its message too.
- **History has a step for each action**: a card and the follower taken to the court after it are two steps, each with its own message, its own row in the log, its own mark on the timeline and its own board (`perAction` in `play/story.ts`). The owner chose this on 29 December 2026 over one step for the whole turn.
- **A shape as well as a colour** tells the factions apart.
- **A home has a line round it in the colour of its faction's pieces**, with a pale edge as the pieces have (`.edge-home` in `Board.tsx`); the owner chose this on 28 December 2026. The struggle that is now has a heavy pale line on a dark one, and its land is lit (`.edge-now`).
- Letters have a contrast of at least 4.5 to 1 on what they stand on.
- A new colour or size gets a name in `src/style/tokens.css` first.

## Trying out a change

- `yarn trial` serves the trial version: the real game, opened at any moment of a game (`trial/moments.ts`).
- On a computer the trial version has a choice of screen above it: this screen, an iPhone 13 mini or the latest ordinary iPhone (`trial/Views.tsx`). The sizes are in `trial/screens.json`, for the screenshots too: a new phone goes there.
- `yarn shots` takes screenshots of it on phones and a computer. The owner likes to see every change on screen that way, and to try it before it is merged.
- The skill `trial-version` tells how to give the owner something to try on a phone.
- Do not write a new test page or screenshot script: extend these.

## Release notes

`src/game/whatsNew.ts`: what a player reads under What's new, once after an update and again from Settings. An entry is for news worth a popup; the text of an entry already merged to main is history. Don't change it; add a new entry instead. Every line has a tag: new, improved, changed or fixed. The names of the theme stay out of it.
