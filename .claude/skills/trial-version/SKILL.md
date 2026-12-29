---
name: trial-version
description: Make a playable trial version or screenshots of a change to the game, before it is merged. Use when the owner wants to try, see or compare a change to the screen, or when you want to look at your own change.
---

# A trial version and screenshots

The trial version (`trial/`) is the real game from `src/`, opened at a chosen
moment of a game. Do not write a new test page or screenshot script: extend
this one, so that the next change has it too.

## Look at it yourself first

```sh
yarn trial                                    # http://localhost:5173/emperor-is-dead/trial/?at=middle
yarn shots                                    # the middle of a game on every screen of trial/screens.json
yarn shots --at start,late,end --screen phone,computer
yarn shots --tap '[data-card]' --tap '.edge-choice'    # with a card chosen and a region tapped
```

- The moments (`at`) are in `trial/moments.ts`: `start`, `first`, `middle`,
  `late`, `end`, `people` and `teams`. Each is a whole game from its start,
  played on by the computer, so History and taking back work.
- On a computer a choice above the game shows it on this screen, an iPhone 13
  mini or the latest ordinary iPhone (`view=mini`, `view=iphone`). The owner
  tries a trial version that way from a computer.
- Others in the address: `level` (easy, normal, hard) and `seed` for another
  game.
- Pictures go to `shots/` (not in git). **Look at every picture before you
  show it**: cut-off text, buttons over each other, pieces outside their
  region.
- A moment that is missing (a full region, a tie): add it to
  `trial/moments.ts`; its test opens every moment.

## Something to try on a phone

1. Build it, opened where the change shows:
   `VITE_TRIAL="at=middle&level=hard" yarn trial:build`. The result is in
   `dist-trial/`, with relative addresses, so it works from any folder.
2. Publish the folder as an artifact, `index.html` and everything in `assets/`
   under the same paths. It needs no server and keeps nothing on the device.
3. To try several open changes together, merge their branches into a branch
   you do not push, and build from that.

What the owner wants of a trial version:

- **The game fills the whole screen.** No page around it, no phone frame, no
  explanation above it. Explain in the message.
- **A game that is under way**, with its start and every move, so that History
  and taking back work.
- **Several proposals: one trial version with a choice above the game** that
  switches between them while the game goes on, never a trial version each
  (the owner, 29 December 2026). `trial/Proposals.tsx` does it:
  `VITE_TRIAL="at=middle&proposals=look:plain,bold&names=..." yarn trial:build`
  sets `data-look` on the page; the game reads it where the proposals differ
  and hears "proposal" on the window when another is chosen.
  Name a proposal by what it looks like, and show them beside each other in
  one picture too.
- The question with it is short: what is different, and what to choose.

## After the choice

Put what was chosen in `src/`, and leave the proposals that lost out of the
branch. If the choice is a rule for later changes, add it to "How the game
looks" in `CLAUDE.md`.
