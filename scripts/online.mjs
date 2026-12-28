// Two browsers play a whole online game against the server on this machine:
// `yarn test:online`. It builds the site for that server into dist-online/,
// starts the worker (server/, needs `yarn install` there) and plays by
// tapping what the screens offer. CHROME=<path> uses a Chrome that is
// already there. With --shots it leaves screenshots in shots/.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const shots = process.argv.includes("--shots");
const PORT = 4179;
const API = "http://localhost:8787";
const url = `http://localhost:${PORT}/emperor-is-dead/`;
// Each table: who invites, and who joins from the link.
const TABLES = [
  { host: { name: "phone", width: 360, height: 740 }, guest: { name: "computer", width: 1280, height: 800 }, clock: "realtime" },
  { host: { name: "landscape", width: 740, height: 360 }, guest: { name: "narrow", width: 320, height: 568 }, clock: "async" },
];

const built = spawnSync("node_modules/.bin/vite", ["build", "--outDir", "dist-online"], { env: { ...process.env, VITE_ONLINE_SERVER: API }, stdio: ["ignore", "ignore", "inherit"] });
if (built.status) process.exit(1);
const worker = spawn("node_modules/.bin/wrangler", ["dev", "--port", "8787"], { cwd: "server", stdio: "ignore", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
const site = spawn("node_modules/.bin/vite", ["preview", "--outDir", "dist-online", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });

let seed = 3;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed / 2 ** 31);
const any = (list) => list[Math.floor(random() * list.length)];

async function device(browser, screen, errors) {
  const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.name !== "computer", deviceScaleFactor: shots ? 2 : 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errors.push(`${screen.name}: ${e}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${screen.name}: ${m.text()}`));
  page.shot = async (name) => shots && (await page.screenshot({ path: `shots/online-${screen.name}-${name}.png` }));
  page.fits = async (what) => {
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${screen.name}: ${what} is wider than the screen`);
  };
  return page;
}

/** One turn of whoever is asked something. Returns false when nothing is asked of this page. */
async function turn(page, n) {
  try {
    return await act(page, n);
  } catch (e) {
    // A region decided by the friend's move came up while this player reached for a card: that is answered first.
    if (await page.locator("[data-struggle-ok]").count()) return true;
    throw e;
  }
}

async function act(page, n) {
  if (await page.locator("[data-struggle-ok]").count()) {
    if (n > 8) await page.shot("5-struggle");
    await page.locator("[data-struggle-ok]").click();
    return true;
  }
  // The hand stays in view while the friend plays: Pass is there when this player is asked.
  if (!(await page.locator("[data-pass]:enabled").count())) return false;
  const cards = await page.locator("[data-hand] [data-card]:enabled").count();
  if (!cards || random() < 0.4) {
    // Now and then: pass on, so that the server passes for this player.
    const on = page.locator("[data-pass-on]");
    if ((await on.count()) && random() < 0.4) await on.click();
    else {
      await page.locator("[data-pass]").click();
      if (await page.locator("[data-pass-yes]").count()) await page.locator("[data-pass-yes]").click();
    }
  } else {
    // A card that lies under another is tapped on the edge that shows.
    await page.locator("[data-hand] [data-card]:enabled").nth(Math.floor(random() * cards)).click({ position: { x: 12, y: 60 } });
    for (let taps = 0; taps < 12; taps++) {
      if (await page.locator("[data-confirm]:enabled").count()) break;
      // The followers on the card go to the map in any order: now and then another one first.
      const others = await page.locator("[data-take][aria-pressed=false]").all();
      if (others.length && random() < 0.5) await any(others).click();
      // A piece is tapped where it lies, not on its way there.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity && a.effect?.target?.closest?.(".board")).map((a) => a.finished.catch(() => {}))));
      const offered = await page.locator(".edge-choice, .piece-choice").all();
      if (!offered.length) throw new Error(`nothing to tap: ${await page.locator("[data-prompt]").last().innerText()}`);
      const tap = any(offered);
      // A region is tapped on its name: the middle of its outline may lie outside it.
      const region = await tap.getAttribute("data-region");
      const box = await (region ? page.locator(`[data-name="${region}"]`) : tap).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    await page.locator("[data-confirm]").click();
  }
  // The move is with the server when the hand is gone, or asked for again.
  await page.locator("[data-pass]:enabled, [data-standing], [data-end], [data-struggle-ok]").first().waitFor();
  return true;
}

async function play(browser, table) {
  const errors = [];
  const host = await device(browser, table.host, errors);
  const guest = await device(browser, table.guest, errors);
  await host.goto(url);
  await host.locator("[data-online]").click();
  await host.locator("[data-name]").fill("Giel");
  await host.locator(`[data-clock=${table.clock}]`).click();
  await host.fits("the start of online");
  await host.shot("1-new");
  await host.locator("[data-invite]").click();
  await host.locator("[data-waiting]").waitFor();
  await host.fits("the invite");
  await host.shot("2-invite");
  const link = await host.locator("[data-link]").inputValue();

  await guest.goto(link);
  await guest.locator("[data-join-yes]").waitFor();
  if (new URL(guest.url()).search) throw new Error("the invite stayed in the address");
  await guest.locator("[data-name]").fill("Sanne");
  await guest.fits("the invite as the friend sees it");
  await guest.shot("3-join");
  await guest.locator("[data-join-yes]").click();
  // Both are at the table, and one of them is asked to play.
  await Promise.all([host, guest].map((p) => p.locator("[data-prompt]").waitFor()));
  await Promise.all([host, guest].map((p) => p.locator("[data-pass], [data-standing]").first().waitFor()));
  await host.shot("4-table");
  await guest.shot("4-table");

  let turns = 0;
  for (let idle = 0; turns < 200 && idle < 100; ) {
    if ((await host.locator("[data-end]").count()) && (await guest.locator("[data-end]").count())) break;
    let moved = false;
    for (const page of [host, guest]) moved = (await turn(page, turns)) || moved;
    if (moved) (turns++, (idle = 0));
    else (idle++, await host.waitForTimeout(50));
    if (turns === 6) await Promise.all([host.shot("6-playing"), guest.shot("6-playing")]);
    // Half way, the friend closes the app and opens it again: the game is on top of the start.
    if (turns === 10) {
      await guest.goto(url);
      await guest.locator("[data-game]").waitFor();
      await guest.shot("7-your-games");
      await guest.locator("[data-game]").click();
      await guest.locator("[data-prompt], [data-end]").first().waitFor();
      turns++;
    }
  }
  const [a, b] = await Promise.all([host, guest].map((p) => p.locator("[data-end]").innerText()));
  if (a.split("\n").slice(0, 2).join() !== b.split("\n").slice(0, 2).join()) throw new Error(`the two screens tell another end: ${a} / ${b}`);
  for (const page of [host, guest]) await page.fits("the table");
  await host.shot("8-end");
  await guest.shot("8-end");
  await host.locator("[data-new]").click();
  await host.locator("[data-lobby] [data-game]").waitFor();
  await host.shot("9-your-games");
  if (errors.length) throw new Error(errors.join("; "));
  console.log(`${table.host.name} and ${table.guest.name}: ${turns} turns. ${a.split("\n")[0]}`);
}

let failed = false;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
try {
  if (shots) mkdirSync("shots", { recursive: true });
  const up = (address, ok) => fetch(address).then(ok, () => false);
  for (let i = 0; i < 240; i++) {
    if ((await up(url, (r) => r.ok)) && (await up(`${API}/games/nothere00`, (r) => r.status === 403 || r.status === 404))) break;
    if (i === 239) throw new Error("the site or the server did not start");
    await new Promise((r) => setTimeout(r, 250));
  }
  await Promise.all(TABLES.map((t) => play(browser, t).catch((e) => { throw new Error(`${t.host.name} and ${t.guest.name}: ${e.message}`); })));
} catch (e) {
  failed = true;
  console.error(e);
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/failed-online-${p.viewportSize().width}.png` }).catch(() => {});
} finally {
  await browser.close();
  worker.kill();
  site.kill();
}
process.exit(failed ? 1 : 0);
