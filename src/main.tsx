import "@fontsource/josefin-sans/400.css";
import "@fontsource/josefin-sans/600.css";
import "./style/tokens.css";
import "./game/game.css";
import "./game/online.css";
import "./game/tutorial/tutorial.css";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./game/Game";
import { tidyAddress } from "./game/versionCheck";

tidyAddress();
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Game />
  </React.StrictMode>,
);
