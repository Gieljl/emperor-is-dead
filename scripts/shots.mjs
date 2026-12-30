// Screenshots of the trial version, on phones and a computer:
//
//   yarn shots                                   the middle of a game on every screen
//   yarn shots --at start,middle,end             other moments (trial/main.tsx lists them)
//   yarn shots --screen phone,landscape          only these screens
//   yarn shots --tap '[data-card]' --tap '.edge-choice'   with something tapped first
//   yarn shots --tap '.piece-choice' --after 250  the picture this long after the last tap: something on its way
//   yarn shots --level hard --seed 3             another game
//   yarn shots --theme warden                    with another theme (themes/themes.ts)
//   yarn shots --proposals look:bold             one proposal of several (trial/Proposals.tsx)
//   yarn shots --name swap                       a name behind the pictures' own, to keep several
//   yarn shots --screen computer --view mini     the computer, showing the game at the size of a phone
//
// The pictures go to shots/ (not in git). CHROME=<path> uses a Chrome that is already there.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const list = (name, otherwise) => (all(name)[0] ?? otherwise).split(",");

// The screens, with an iPhone 13 mini and the latest ordinary iPhone among them; the trial version shows the same.
const SCREENS = JSON.parse(readFileSync("trial/screens.json", "utf8"));
const screens = list("screen", Object.keys(SCREENS).join(","));
const moments = list("at", "middle");
const taps = all("tap");
const more = ["level", "seed", "view", "proposals", "theme"].flatMap((name) => (all(name)[0] ? [`&${name}=${all(name)[0]}`] : [])).join("");

const PORT = 4183;
const server = spawn("node_modules/.bin/vite", ["--config", "trial/vite.config.ts", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const url = `http://localhost:${PORT}/emperor-is-dead/trial/`;
let failed = false;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
try {
  mkdirSync("shots", { recursive: true });
  for (let i = 0; i < 60; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  for (const at of moments) {
    for (const name of screens) {
      if (!SCREENS[name]) throw new Error(`No screen called ${name}: ${Object.keys(SCREENS).join(", ")}`);
      const page = await browser.newPage({ viewport: { width: SCREENS[name].width, height: SCREENS[name].height }, deviceScaleFactor: 2, hasTouch: name !== "computer" });
      page.on("pageerror", (e) => ((failed = true), console.error(`${at} on ${name}: ${e}`)));
      // With --view the computer shows the game at the size of that phone; without, the game stands alone.
      await page.goto(`${url}?at=${at}${more}${all("view")[0] ? "" : "&alone=1"}`);
      await (SCREENS[all("view")[0]] ? page.frameLocator(".views-phone") : page).locator(".table, .page, .home, .camp").first().waitFor();
      for (const tap of taps) {
        // A region is tapped on its name: the middle of its outline may lie outside it.
        // A card further along the hand comes into view first, and what a tap moves comes to rest.
        // A piece that sways never comes to rest, and needs no scrolling.
        await page.locator(tap).first().scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(700);
        const region = (await page.locator(tap).first().getAttribute("data-region")) ?? (await page.locator(tap).first().getAttribute("data-near"));
        const box = await (region ? page.locator(`[data-name="${region}"]`) : page.locator(tap).first()).boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }
      // Until what moves has come to rest, or with --after while it is on its way.
      await page.waitForTimeout(Number(all("after")[0] ?? 900));
      const file = `shots/${at}-${name}${all("name")[0] ? `-${all("name")[0]}` : ""}.png`;
      await page.screenshot({ path: file });
      console.log(file);
      await page.close();
    }
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
