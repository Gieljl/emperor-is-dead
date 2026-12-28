// Draws the app's icons for a phone's Home Screen from public/icon.svg, and public/logo.svg for the start:
// `node scripts/icons.mjs` (CHROME=<path> uses a Chrome that is already there).
// Run it again after a change to that drawing and commit the pictures.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const svg = readFileSync("public/icon.svg", "utf8");
// A phone cuts its own shape out of the picture: the ground fills the square and the mark keeps clear of the edge.
// The lines of the sand run on past the square in the drawing, so they still reach the edge here.
const filled = svg.replace(' rx="12"', "").replace('<g id="mark">', '<g id="mark" transform="translate(32 32) scale(0.78) translate(-32 -32)">');
if (filled === svg) throw new Error("public/icon.svg needs a clip with rx=\"12\" and a <g id=\"mark\">");
// Over the name at the start the mark stands on the page itself, so without the round corners.
writeFileSync("public/logo.svg", svg.replace(' rx="12"', ""));
const ICONS = [
  { file: "icon-192.png", size: 192, svg },
  { file: "icon-512.png", size: 512, svg },
  { file: "icon-maskable-512.png", size: 512, svg: filled },
  { file: "apple-touch-icon.png", size: 180, svg: filled },
];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
for (const icon of ICONS) {
  const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
  await page.setContent(`<style>html, body { margin: 0; background: transparent; } svg { display: block; width: 100%; height: 100% }</style>${icon.svg}`);
  await page.screenshot({ path: `public/${icon.file}`, omitBackground: true });
  await page.close();
}
await browser.close();
