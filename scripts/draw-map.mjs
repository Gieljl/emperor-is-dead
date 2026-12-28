// Draws the board to look at: `yarn map` writes map/*.svg and *.png (not in git).
// The pictures need a Chrome: CHROME_PATH, or the one playwright-core finds.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const vite = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { drawBoard } = await vite.ssrLoadModule("/src/game/map/draw.ts");
const { DUNE } = await vite.ssrLoadModule("/src/game/themes/dune.ts");
const { newGame } = await vite.ssrLoadModule("/src/game/engine/engine.ts");

const start = newGame(2, 11);
const late = newGame(2, 11);
["scottish", "unstable", "welsh", "english", "unstable"].forEach((result, i) => {
  late.regions[late.order[i]] = { followers: { scottish: 0, welsh: 0, english: 0 }, result };
  late.struggle++;
});

const font = readFileSync("node_modules/@fontsource/josefin-sans/files/josefin-sans-latin-600-normal.woff2").toString("base64");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
mkdirSync("map", { recursive: true });
const shots = [["empty", undefined, 1000, 2], ["start", start, 1000, 2], ["late", late, 1000, 2], ["phone", start, 360, 3]];
await Promise.all(
  shots.map(async ([name, state, width, scale]) => {
    const svg = drawBoard(DUNE, state);
    writeFileSync(`map/${name}.svg`, svg);
    const page = await browser.newPage({ viewport: { width, height: Math.round(width * 1.28) }, deviceScaleFactor: scale });
    await page.setContent(`<style>@font-face{font-family:"Josefin Sans";font-weight:600;src:url(data:font/woff2;base64,${font})}body{margin:0}svg{display:block;width:100%}</style>${svg}`);
    await page.evaluate(() => document.fonts.load('600 20px "Josefin Sans"'));
    await page.screenshot({ path: `map/${name}.png` });
  }),
);
await browser.close();
await vite.close();
