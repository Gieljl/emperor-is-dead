// Draws the app's icons for a phone's Home Screen from public/icon.svg:
// `node scripts/icons.mjs` (CHROME=<path> uses a Chrome that is already there).
// Run it again after a change to that drawing and commit the pictures.
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const svg = readFileSync("public/icon.svg", "utf8");
const drop = svg.match(/<path[^>]*\/>/)[0];
const ground = svg.match(/<rect[^>]*fill="([^"]+)"/)[1];
// A phone cuts its own shape out of the picture: the ground fills the square and the drop keeps clear of the edge.
const filled = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${ground}"/><g transform="translate(32 32) scale(0.78) translate(-32 -32)">${drop}</g></svg>`;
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
