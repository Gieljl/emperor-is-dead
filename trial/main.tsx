// The trial version: the real game from src/, opened at a chosen moment of a
// game, to try a change or to take screenshots of it. Nothing is kept on the
// device, so every opening is the same.
//
//   ?at=middle            the moment, see moments.ts
//   &level=hard           the computer's level (easy, normal, hard)
//   &seed=7               another game
//   &proposals=look:plain,bold   several proposals with a choice above the game, see Proposals.tsx
//   &theme=warden         the theme to open with, see themes/themes.ts; Settings changes it
//   &view=mini            on a computer: at the size of a phone, see Views.tsx
//
// VITE_TRIAL holds the same for a build that has no address to read them from:
//   VITE_TRIAL="at=late&level=hard" yarn trial:build

import "@fontsource/josefin-sans/400.css";
import "@fontsource/josefin-sans/600.css";
import "../src/style/tokens.css";
import "../src/game/game.css";
import "../src/game/tutorial/tutorial.css";
import "../src/game/online.css";
import "./trial.css";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { LEVELS, Level } from "../src/game/ai/ai";
import { Game } from "../src/game/Game";
import { loadSettings, storeSettings } from "../src/game/settings";
import { MOMENTS, OPENINGS } from "./moments";
import { Proposals } from "./Proposals";
import { Views } from "./Views";

const asked = new URLSearchParams(location.search);
const built = new URLSearchParams(import.meta.env.VITE_TRIAL ?? "");
const param = (name: string) => asked.get(name) ?? built.get(name);

const level: Level = LEVELS.find((l) => l === param("level")) ?? "normal";
const seed = Number(param("seed")) || 7;

const at = param("at") ?? "middle";
const moment = MOMENTS[at] ?? MOMENTS.middle;
document.documentElement.dataset.trial = at;
const theme = param("theme");
if (theme) storeSettings({ ...loadSettings(), theme });
const game = (
  <Proposals asked={param("proposals")} names={param("names")}>
    <Game start={moment(level, seed)} opening={OPENINGS[at]} />
  </Proposals>
);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {asked.has("alone") ? game : <Views first={param("view")}>{game}</Views>}
  </React.StrictMode>,
);
