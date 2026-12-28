// Browsers play whole online games against the server on this machine, two
// with an invite link and three who meet in the waiting room:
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
// Each table: who starts the game, and who joins: from the link, or (open) from the waiting room.
const TABLES = [
  { host: { name: "phone", width: 360, height: 740 }, guests: [{ name: "computer", width: 1280, height: 800 }], clock: "realtime" },
  { host: { name: "landscape", width: 740, height: 360 }, guests: [{ name: "narrow", width: 320, height: 568 }], clock: "async" },
  {
    host: { name: "three-phone", width: 375, height: 812 },
    guests: [
      { name: "three-narrow", width: 320, height: 568 },
      { name: "three-computer", width: 1280, height: 800 },
    ],
    clock: "async",
    open: true,
  },
];
const NAMES = ["Sanne", "Ben"];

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
  // A device whose seat moved to another is refused by the server from then on, as it should be.
  page.on("console", (m) => m.type() === "error" && !page.left && errors.push(`${screen.name}: ${m.text()}`));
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

/** The chat: one says something, another sees the mark, reads it and answers. */
async function chat(one, other) {
  await one.locator("[data-menu]").click();
  await one.locator("[data-chat]").click();
  await one.locator("[data-chat-text]").fill("Good luck, and may the spice flow your way");
  await one.locator("[data-chat-send]").click();
  await one.locator("[data-chat-lines] li").first().waitFor();
  await one.shot("6-chat");
  await one.fits("the chat");
  await one.locator(".popup [aria-label=Close]").click();
  await other.locator("[data-menu][data-unread]").waitFor();
  await other.shot("6-chat-new");
  // A region decided meanwhile is answered first: its popup lies over the menu.
  if (await other.locator("[data-struggle-ok]").count()) await other.locator("[data-struggle-ok]").click();
  await other.locator("[data-menu]").click();
  await other.locator("[data-chat]").click();
  await other.locator("[data-chat-lines] li").first().waitFor();
  await other.locator("[data-chat-text]").fill("You too");
  await other.locator("[data-chat-send]").click();
  await other.locator("[data-chat-lines] li").nth(1).waitFor();
  await other.fits("the chat");
  await other.locator(".popup [aria-label=Close]").click();
  if (await other.locator("[data-menu][data-unread]").count()) throw new Error("the chat was read, and is still marked as new");
}

/** A player goes on on another device: the link from the menu, opened there. The old device is out of the game. */
async function move(browser, page, screen, errors) {
  if (await page.locator("[data-struggle-ok]").count()) await page.locator("[data-struggle-ok]").click();
  await page.locator("[data-menu]").click();
  await page.locator("[data-handover]").click();
  await page.locator("[data-handover-make]").click();
  const link = await page.locator("[data-link]").inputValue();
  await page.shot("7-other-device");
  await page.fits("the link for another device");
  const next = await device(browser, { ...screen, name: `${screen.name}-moved` }, errors);
  page.left = true;
  await next.goto(link);
  await next.locator("[data-prompt]").waitFor();
  if (new URL(next.url()).search) throw new Error("the link of the seat stayed in the address");
  await page.locator("[data-gone]").waitFor();
  await page.context().close();
  return next;
}

async function play(browser, table) {
  const errors = [];
  const host = await device(browser, table.host, errors);
  const guests = [];
  for (const screen of table.guests) guests.push(await device(browser, screen, errors));
  const players = guests.length + 1;
  await host.goto(url);
  await host.locator("[data-play]").click();
  await host.locator("[data-online]").click();
  await host.locator("[data-name]").fill("Giel");
  await host.locator(`[data-players="${players}"]`).click();
  await host.locator(`[data-clock=${table.clock}]`).click();
  if (table.open) await host.locator("[data-who=anyone]").click();
  await host.fits("the start of online");
  await host.shot("1-new");
  await host.locator("[data-invite]").click();
  await host.locator("[data-waiting]").waitFor();
  await host.fits("the invite");
  await host.shot("2-invite");
  const link = await host.locator("[data-link]").inputValue();
  const id = new URL(link).searchParams.get("join").split(".")[0];

  for (const [i, guest] of guests.entries()) {
    if (table.open) {
      // No link: the game is found in the waiting room.
      await guest.goto(url);
      await guest.locator("[data-play]").click();
      await guest.locator("[data-online]").click();
      await guest.locator(`[data-open-game="${id}"]`).waitFor();
      await guest.fits("the waiting room");
      await guest.shot("3-waiting-room");
      await guest.locator(`[data-open-game="${id}"]`).click();
    } else await guest.goto(link);
    await guest.locator("[data-join-yes]").waitFor();
    if (new URL(guest.url()).search) throw new Error("the invite stayed in the address");
    await guest.locator("[data-name]").fill(NAMES[i]);
    await guest.fits("the invite as the friend sees it");
    await guest.shot("3-join");
    await guest.locator("[data-join-yes]").click();
    if (i < guests.length - 1) {
      await guest.locator("[data-waiting]").waitFor();
      await host.locator("[data-there]", { hasText: NAMES[i] }).waitFor();
      await host.shot("2-invite-joined");
    }
  }
  // All are at the table, and one of them is asked to play.
  const pages = [host, ...guests];
  await Promise.all(pages.map((p) => p.locator("[data-prompt]").waitFor()));
  await Promise.all(pages.map((p) => p.locator("[data-pass], [data-standing]").first().waitFor()));
  await Promise.all(pages.map((p) => p.shot("4-table")));
  await chat(pages[1], host);

  let turns = 0;
  let moved = false;
  for (let idle = 0; turns < 300 && idle < 100; ) {
    if ((await Promise.all(pages.map((p) => p.locator("[data-end]").count()))).every(Boolean)) break;
    let acted = false;
    for (const page of pages) acted = (await turn(page, turns)) || acted;
    if (acted) (turns++, (idle = 0));
    else (idle++, await host.waitForTimeout(50));
    if (turns === 6) await Promise.all(pages.map((p) => p.shot("6-playing")));
    // Half way, a friend closes the app and opens it again: the game is on top of the start.
    if (turns >= 10 && !moved) {
      moved = true;
      const guest = pages[1];
      await guest.goto(url);
      // The page opens where it was left, or on the homepage with the way on.
      await guest.locator("[data-game], [data-continue]").first().waitFor();
      if (await guest.locator("[data-continue]").count()) await guest.locator("[data-continue]").click();
      await guest.locator("[data-game]").waitFor();
      await guest.shot("7-your-games");
      await guest.locator("[data-game]").click();
      await guest.locator("[data-prompt], [data-end]").first().waitFor();
      // And the last one goes on on another device.
      if (table.open && !(await guest.locator("[data-end]").count())) pages[pages.length - 1] = await move(browser, pages[pages.length - 1], table.guests[table.guests.length - 1], errors);
    }
  }
  const ends = await Promise.all(pages.map((p) => p.locator("[data-end]").innerText()));
  const told = ends.map((e) => e.split("\n").slice(0, 2).join());
  if (new Set(told).size > 1) throw new Error(`the screens tell another end: ${told.join(" / ")}`);
  for (const page of pages) await page.fits("the table");
  await Promise.all(pages.map((p) => p.shot("8-end")));
  if (table.open) {
    // A rematch: the host asks, a friend sees it on the end and joins.
    await host.locator("[data-new]").click();
    await host.locator("[data-waiting]").waitFor();
    await pages[1].locator("[data-new]", { hasText: "Join the rematch" }).click();
    await pages[1].locator("[data-waiting]").waitFor();
    await host.locator("[data-there]", { hasText: NAMES[0] }).waitFor();
    await host.shot("9-rematch");
    await host.locator("[data-waiting] .btn", { hasText: "Back" }).click();
  } else await host.locator("[data-end] [data-leave]").click();
  // The game that was played stands under Played, and is taken off the list with its cross.
  await host.locator("[data-camp] [data-played] [data-game]").waitFor();
  await host.fits("your games");
  await host.shot("9-your-games");
  await host.locator("[data-played] [data-forget]").click();
  await host.locator("[data-played]").waitFor({ state: "detached" });
  if (errors.length) throw new Error(errors.join("; "));
  console.log(`${[table.host, ...table.guests].map((x) => x.name).join(", ")}: ${turns} turns. ${ends[0].split("\n")[0]}`);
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
  await Promise.all(TABLES.map((t) => play(browser, t).catch((e) => { throw new Error(`${t.host.name}: ${e.message}`); })));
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
