// Plays whole games in Chrome, on a phone and on a computer, by tapping what
// the screen offers: `yarn build && yarn test:browser`. CHROME=<path> uses a
// Chrome that is already there. With --shots it leaves
// screenshots in shots/.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const shots = process.argv.includes("--shots");
const PORT = 4179;
const url = `http://localhost:${PORT}/emperor-is-dead/`;
const server = spawn("node_modules/.bin/vite", ["preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
const SCREENS = [
  // `against` is who plays the other seats: people on the same device, or the computer at a level.
  { name: "phone", width: 360, height: 740, players: 2, against: "hard" },
  { name: "narrow", width: 320, height: 568, players: 3, against: "" },
  { name: "landscape", width: 740, height: 360, players: 2, against: "" },
  { name: "computer", width: 1280, height: 800, players: 4, against: "normal" },
];

/** The card taken up, its text and the buttons beside it are whole and on the screen. */
const risen = (page) =>
  page.evaluate(() => {
    const on = (el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    };
    const card = document.querySelector(".risen");
    const text = card.querySelector(".face-text").getBoundingClientRect();
    return on(card) && text.bottom <= card.getBoundingClientRect().bottom && [...document.querySelectorAll(".orders .prompt, .orders .btn")].every(on);
  });

/** From the homepage to where games start. */
const enter = (page) => page.locator("[data-play]").click();

let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed / 2 ** 31);
const any = (list) => list[Math.floor(random() * list.length)];

async function play(browser, screen) {
  const page = await browser.newPage({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.name !== "computer", deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const shot = async (name) => shots && (await page.screenshot({ path: `shots/${screen.name}-${name}.png` }));
  await page.goto(url);
  await shot("0-home");
  await enter(page);
  await page.getByRole("radio", { name: `${screen.players} players` }).click();
  for (let i = 1; i < screen.players; i++) await page.locator(`[data-kind="${i}"]`).selectOption(screen.against);
  await shot("1-start");
  await page.locator("[data-start]").click();
  await shot("2-first-turn");
  let moves = 0;
  let half = false;
  // The cards of the hand lie beside each other, none over another, each with its name whole. A hand wider than
  // the screen is swiped: its last card comes into view.
  const hand = await page.evaluate(() => {
    const box = document.querySelector("[data-hand]");
    const cards = [...box.querySelectorAll("[data-card]")].map((c) => [c.getBoundingClientRect(), c.querySelector(".face-name")]);
    const apart = cards.every(([c], i) => !i || c.left >= cards[i - 1][0].right);
    const names = cards.every(([c, n]) => n.scrollWidth <= n.clientWidth && n.getBoundingClientRect().bottom <= c.bottom);
    box.scrollLeft = box.scrollWidth;
    const right = box.querySelector("[data-card]:last-child, .hand-place:last-child [data-card]").getBoundingClientRect().right;
    box.scrollLeft = 0;
    return { apart, names, right };
  });
  if (!hand.apart || hand.right > screen.width || !hand.names) throw new Error(`${screen.name}: the hand does not fit: ${JSON.stringify(hand)}`);
  for (; moves < 200; moves++) {
    // The computer may be thinking: wait until the screen asks for something again.
    await page.locator("[data-end], [data-struggle-ok], [data-pass]").first().waitFor();
    if (await page.locator("[data-end]").count()) break;
    if (await page.locator("[data-struggle-ok]").count()) {
      if (moves > 6 && !half) await shot("4-struggle");
      await page.locator("[data-struggle-ok]").click();
      continue;
    }
    const cards = await page.locator("[data-hand] [data-card]").count();
    const was = JSON.stringify(await page.locator(".zoom-box").boundingBox());
    // Pass more often than not, so that struggles come while cards are left.
    if (!cards || random() < 0.45) {
      await page.locator("[data-pass]").click();
      if (await page.locator("[data-pass-yes]").count()) await page.locator("[data-pass-yes]").click();
      continue;
    }
    // A card further along the hand is swiped into view first.
    await page.locator("[data-hand] [data-card]").nth(Math.floor(random() * cards)).click({ position: { x: 12, y: 60 } });
    const map = async () => JSON.stringify(await page.locator(".zoom-box").boundingBox());
    if (screen.height > 640 && was !== (await map())) throw new Error(`${screen.name}: the map moved when a card was taken up`);
    // The card may come from the edge of the screen: it is looked at once it lies still.
    await page.evaluate(() => Promise.all((document.querySelector(".risen")?.getAnimations() ?? []).map((a) => a.finished.catch(() => {}))));
    if (!(await risen(page))) throw new Error(`${screen.name}: the card taken up does not fit the screen`);
    if (shots && moves === 3) await page.waitForTimeout(450), await shot("3a-followers-arrive");
    // Tap what is offered until the move can be confirmed.
    for (let taps = 0; taps < 12; taps++) {
      if (await page.locator("[data-confirm]:enabled").count()) break;
      // The followers on the card go to the map in any order: now and then another one first.
      const others = await page.locator("[data-take][aria-pressed=false]").all();
      if (others.length && random() < 0.5) await any(others).click();
      // A piece is tapped where it lies, not on its way there.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity && a.effect?.target?.closest?.(".board")).map((a) => a.finished.catch(() => {}))));
      const offered = await page.locator(".edge-choice, .piece-choice").all();
      // Where followers are asked, now and then a region is brought near first and put back: the card stays up through both.
      const nears = await page.locator(".edge-near").all();
      if (nears.length && random() < 0.5) {
        const near = await any(nears).getAttribute("data-near");
        const name = await page.locator(`[data-name="${near}"]`).boundingBox();
        await page.mouse.click(name.x + name.width / 2, name.y + name.height / 2);
        await page.waitForTimeout(650);
        if ((await page.locator(".board").getAttribute("data-near")) !== near) throw new Error(`${screen.name}: a tap on ${near} does not bring it near: ${await page.locator("[data-prompt]").innerText()}`);
        const piece = await page.locator(`[data-piece^="${near}:"].piece-choice circle`).first().boundingBox();
        // A finger wide, unless the screen is so small that the region would leave no table to tap beside it.
        const [land, room] = [await page.locator("[data-held]").boundingBox(), await page.locator(".zoom-box").boundingBox()];
        const full = land.width > room.width * 0.7 || land.height > room.height * 0.7;
        if (piece.width < 40 && !full) throw new Error(`${screen.name}: a follower in ${near}, brought near, is ${Math.round(piece.width)} px for a finger`);
        const beside = await page.evaluate(() => {
          const b = document.querySelector(".zoom-box").getBoundingClientRect();
          const spots = [0.5, 0.2, 0.8].flatMap((part) => [[b.x + b.width * part, b.y + 8], [b.x + 8, b.y + b.height * part], [b.right - 8, b.y + b.height * part]]);
          return spots.find(([x, y]) => document.elementFromPoint(x, y)?.matches("[data-away]")) ?? null;
        });
        if (!beside) throw new Error(`${screen.name}: nowhere to tap beside ${near}`);
        await page.mouse.click(...beside);
        await page.waitForTimeout(650);
        if (await page.locator(".board[data-near]").count()) throw new Error(`${screen.name}: a tap beside ${near} does not put the map back`);
        if (!(await page.locator("[data-back]").count())) throw new Error(`${screen.name}: the card went back when ${near} was brought near`);
      }
      if (!offered.length) throw new Error(`${screen.name}: nothing to tap: ${await page.locator("[data-prompt]").innerText()}`);
      if (moves === 3 && taps === 0) await shot("3-choosing");
      const tap = any(offered);
      // A region is tapped on its name: the middle of its outline may lie outside it.
      const region = await tap.getAttribute("data-region");
      const target = region ? page.locator(`[data-name="${region}"]`) : tap;
      // The card taken up and the buttons beside it lie over the foot of the map: nothing that is offered may lie under them.
      // Its place is looked up and tested in one go, once more after a moment if the screen was still settling.
      const look = () =>
        target.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
          const top = document.elementFromPoint(x, y);
          return { at: [x, y], over: top?.closest(".board") ? "" : `${top?.tagName} ${top?.className} at ${Math.round(x)},${Math.round(y)}` };
        });
      let seen = await look();
      if (seen.over) await page.waitForTimeout(400), (seen = await look());
      if (seen.over) throw new Error(`${screen.name}: ${region ?? (await tap.getAttribute("data-piece"))} is offered and cannot be tapped: over it lies ${seen.over}`);
      const at = seen.at;
      await page.mouse.click(...at);
      // A piece on its way from the card to the map.
      if (shots && moves === 3 && taps === 0) await page.waitForTimeout(220), await shot("3b-on-its-way");
    }
    if (!half && moves > 12) (half = true), await shot("5-confirm");
    await page.locator("[data-confirm]").click();
  }
  if (!(await page.locator("[data-end]").count())) throw new Error(`${screen.name}: the game did not end`);
  await shot("6-end");
  const end = await page.locator("[data-end]").innerText();
  // The page may not scroll sideways, and the game is still there after a reload.
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  if (wide) throw new Error(`${screen.name}: the page is wider than the screen`);
  await page.reload();
  if ((await page.locator("[data-end]").innerText()) !== end) throw new Error(`${screen.name}: the game was not kept`);
  // History is a button on the map: the move between two arrows, then the timeline, then the log too.
  await page.locator("[data-history]").click();
  await page.locator("[data-now]").waitFor();
  await page.locator("[data-earlier]").click();
  await shot("7-history");
  await page.locator("[data-timeline-button]").click();
  if (shots) await page.waitForTimeout(300), await shot("7b-timeline");
  await page.locator("[data-log-button]").click();
  // A tap on a line of the log, a step with the arrow, and a drag of the frame over the timeline.
  await page.locator("[data-told]").first().click();
  if ((await page.locator("[data-timeline] [role=slider]").getAttribute("aria-valuenow")) !== "1") throw new Error(`${screen.name}: the log did not go to the first move`);
  await page.locator("[data-later]").click();
  const here = await page.locator("[data-here]").boundingBox();
  await page.mouse.move(here.x + here.width / 2, here.y + here.height / 2);
  await page.mouse.down();
  await page.mouse.move(here.x + here.width / 2 + 70, here.y + here.height / 2, { steps: 4 });
  await page.mouse.up();
  const at = Number(await page.locator("[data-timeline] [role=slider]").getAttribute("aria-valuenow"));
  if (!(at > 2)) throw new Error(`${screen.name}: the frame on the timeline was not dragged (move ${at})`);
  if ((await page.locator("[aria-current=step]").getAttribute("data-told")) !== String(at)) throw new Error(`${screen.name}: the log does not mark the move on the timeline`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${screen.name}: History is wider than the screen`);
  // The map keeps room beside the log, and its buttons stay on it.
  const room = await page.evaluate(() => {
    const map = document.querySelector(".map").getBoundingClientRect();
    const tool = document.querySelector("[data-log-button]").getBoundingClientRect();
    return { height: map.height, on: tool.top >= map.top && tool.bottom <= map.bottom && tool.right <= map.right };
  });
  if (room.height < 150 || !room.on) throw new Error(`${screen.name}: the map has no room in History (${Math.round(room.height)} px high)`);
  await shot("8-looking-back");
  await page.getByRole("button", { name: "Back to the game" }).click();
  await page.locator("[data-new]").click();
  await page.locator("[data-start]").waitFor();
  if (errors.length) throw new Error(`${screen.name}: ${errors.join("; ")}`);
  console.log(`${screen.name}: ${screen.players} players${screen.against ? ` against the computer (${screen.against})` : ""}, ${moves} turns. ${end.split("\n")[0]}`);
  await page.close();
}

// The start: the notice of a new version, the guide to the Home Screen, and What's new.
async function start(browser, screen) {
  const page = await browser.newPage({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.name !== "computer", deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const shot = async (name) => shots && (await page.screenshot({ path: `shots/${screen.name}-${name}.png` }));
  const fits = async (what) => {
    const out = await page.evaluate(() => [...document.querySelectorAll(".notice, .popup")].some((el) => el.getBoundingClientRect().right > window.innerWidth || el.getBoundingClientRect().left < 0 || el.getBoundingClientRect().bottom > window.innerHeight));
    if (out) throw new Error(`${screen.name}: ${what} does not fit the screen`);
  };
  // The site answers with a page that names other code: a newer version.
  await page.route(/[?&]look=/, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace(/(assets\/index-)/g, "$1newer") });
  });
  await page.goto(url);
  await page.locator(".notice").waitFor();
  await fits("the notice of a new version");
  if (shots) await page.waitForTimeout(500);
  await shot("9-new-version");
  await page.getByRole("button", { name: "Later" }).click();
  if (await page.locator(".notice").count()) throw new Error(`${screen.name}: the notice stayed after Later`);
  await page.locator("[data-install-guide]").click();
  await page.getByRole("radio", { name: screen.name === "narrow" ? "Android" : "iPhone, iPad" }).click();
  await page.locator(".ah-steps button").nth(2).click();
  await fits("the guide to the Home Screen");
  if (shots) await page.waitForTimeout(900);
  await shot("0-add-to-home");
  await page.getByRole("button", { name: "Close" }).click();
  // The rulebook, chapter by chapter, and Settings: each fits, and nothing makes the page wider than the screen.
  await page.locator("[data-rules]").click();
  for (const chapter of await page.locator("[data-chapter]").all()) {
    await chapter.click();
    await fits(`the rulebook at ${await chapter.innerText()}`);
    if (await page.evaluate(() => document.querySelector(".popup-body").scrollWidth > document.querySelector(".popup-body").clientWidth)) throw new Error(`${screen.name}: the rulebook at ${await chapter.innerText()} is wider than its popup`);
    if ((await chapter.getAttribute("data-chapter")) === "cards") await shot("0-rulebook");
  }
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator("[data-settings]").click();
  await page.locator("[data-animations=off]").click();
  if (!(await page.evaluate(() => "still" in document.documentElement.dataset))) throw new Error(`${screen.name}: Animations off did nothing`);
  await page.locator("[data-animations=on]").click();
  await fits("Settings");
  await shot("0-settings");
  await page.getByRole("button", { name: "Close" }).click();
  // Where games start: every page of it fits.
  await enter(page);
  for (const tab of await page.locator(".camp [role=tab]").all()) {
    await tab.click();
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) throw new Error(`${screen.name}: the start at ${await tab.innerText()} is wider than the screen`);
  }
  await page.locator("[data-home]").click();
  // The restart loads the page afresh and leaves the address as it was.
  await page.unroute(/[?&]look=/);
  await page.goto(`${url}?fresh=1`);
  await page.locator("[data-play]").waitFor();
  if (new URL(page.url()).search) throw new Error(`${screen.name}: the address kept ${new URL(page.url()).search}`);
  // What's new: a new player reads it from the start; one who was here before the update gets it once, at the opening.
  if (await page.locator(".popup").count()) throw new Error(`${screen.name}: a new player got a popup at the start`);
  await page.locator("[data-settings]").click();
  await page.locator("[data-whats-new]").click();
  await fits("What's new");
  await page.getByRole("button", { name: "Close" }).click();
  await page.evaluate(() => (localStorage.clear(), localStorage.setItem("emperor:names", "[]")));
  await page.reload();
  await page.locator("[data-release]").first().waitFor();
  await fits("What's new at the opening");
  await shot("0-whats-new");
  await page.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await page.locator("[data-play]").waitFor();
  if (await page.locator(".popup").count()) throw new Error(`${screen.name}: What's new came a second time`);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector("link[rel=manifest]").href)).json());
  for (const icon of manifest.icons) if (!(await fetch(new URL(icon.src, url)).then((r) => r.ok))) throw new Error(`no ${icon.src}`);
  if (errors.length) throw new Error(`${screen.name}: ${errors.join("; ")}`);
  await page.close();
}

// Every card of the hand is taken up and put back, and Assemble is played with its followers in an order of the player's own.
async function cards(browser, screen) {
  const page = await browser.newPage({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.name !== "computer", deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const shot = async (name) => shots && (await page.screenshot({ path: `shots/${screen.name}-card-${name}.png` }));
  await page.goto(url);
  await enter(page);
  await page.getByRole("radio", { name: "2 players" }).click();
  await page.locator('[data-kind="1"]').selectOption("");
  await page.locator("[data-start]").click();
  const map = async () => JSON.stringify(await page.locator(".zoom-box").boundingBox());
  const was = await map();
  const names = await page.locator("[data-hand] [data-card]").evaluateAll((list) => list.map((c) => c.dataset.card));
  for (const [i, name] of names.entries()) {
    if (names.indexOf(name) < i) continue;
    await page.locator("[data-hand] [data-card]").nth(i).click({ position: { x: 12, y: 60 } });
    await page.waitForTimeout(shots ? 1300 : 300);
    if (!(await risen(page))) throw new Error(`${screen.name}: ${name} taken up does not fit the screen`);
    if (screen.height > 640 && (await map()) !== was) throw new Error(`${screen.name}: the map moved when ${name} was taken up`);
    await shot(name);
    // Back into the hand: with the button, or with a tap beside the card, on the table at the head of the map.
    if (i % 2) await page.locator("[data-back]").click();
    else {
      const box = await page.locator(".map").boundingBox();
      await page.mouse.click(box.x + 6, box.y + 6);
    }
    if (shots && name === "assemble") await page.waitForTimeout(110), await shot("back-to-hand");
    await page.locator("[data-hand]").waitFor();
    await page.waitForFunction(() => !document.querySelector(".risen"));
    if ((await page.locator("[data-hand] [data-card]").count()) !== names.length) throw new Error(`${screen.name}: ${name} did not go back into the hand`);
  }
  // Assemble: the followers come from the supply, and the last of them goes to the map first.
  const supply = () => page.locator("[data-supply]").evaluateAll((list) => list.map((n) => Number(n.dataset.n)));
  const before = await supply();
  await page.locator("[data-hand] [data-card=assemble]").first().click({ position: { x: 12, y: 60 } });
  if (shots) await page.waitForTimeout(520), await shot("followers-on-their-way");
  await page.waitForTimeout(900);
  const lying = await page.locator("[data-tray]").count();
  if ((await supply()).reduce((a, b) => a + b) !== before.reduce((a, b) => a + b) - lying) throw new Error(`${screen.name}: the followers on the card are still counted in the supply`);
  const boxes = await page.locator("[data-take]").evaluateAll((list) => list.map((b) => b.getBoundingClientRect().width));
  if (boxes.some((w) => w < 44)) throw new Error(`${screen.name}: a follower on the card is too small to tap`);
  const last = page.locator("[data-take]").last();
  const faction = await last.getAttribute("data-take");
  await last.click();
  await shot("another-first");
  const region = await page.locator(".edge-choice").first().getAttribute("data-region");
  const tap = async () => {
    const box = await page.locator(`[data-name="${await page.locator(".edge-choice").first().getAttribute("data-region")}"]`).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const there = () => page.locator(`[data-piece="${region}:${faction}"]`).count();
  const count = await there();
  await tap();
  if ((await there()) !== count + 1) throw new Error(`${screen.name}: the follower taken up did not go to the region`);
  if (shots) await page.waitForTimeout(260), await shot("to-the-map");
  await page.waitForTimeout(700);
  await shot("one-placed");
  // The follower that went to the map left nothing on the card.
  const left = await page.locator("[data-gone]").evaluateAll((list) => list.map((g) => getComputedStyle(g).visibility));
  if (left.length !== 1 || left[0] !== "hidden") throw new Error(`${screen.name}: a follower that went to the map left something on the card`);
  // Back: it lies on the card again.
  await page.locator("[data-back]").click();
  if ((await page.locator("[data-tray]").count()) !== lying) throw new Error(`${screen.name}: Back did not put the follower on the card again`);
  for (let i = 0; i < lying; i++) await tap();
  // A follower that can be chosen sways: it is tapped where it is now.
  const sways = await page.locator(".piece-choice").first().boundingBox();
  await page.mouse.click(sways.x + sways.width / 2, sways.y + sways.height / 2);
  await page.waitForTimeout(shots ? 800 : 0);
  await shot("confirm");
  await page.locator("[data-confirm]").click();
  await page.locator("[data-news]").waitFor();
  await page.waitForTimeout(shots ? 800 : 0);
  await shot("next-turn");
  if ((await map()) !== was) throw new Error(`${screen.name}: the map moved from one turn to the next`);
  if (errors.length) throw new Error(`${screen.name}: ${errors.join("; ")}`);
  await page.close();
}

/**
 * The tutorial: someone new follows both lessons to the end by tapping the one thing each step leaves to tap.
 * The guide's card stays on the screen, and what a step asks for is never under it.
 */
async function lessons(browser, screen) {
  const page = await browser.newPage({ viewport: { width: screen.width, height: screen.height }, hasTouch: screen.name !== "computer", deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const shot = async (name) => shots && (await page.waitForTimeout(500), await page.screenshot({ path: `shots/${screen.name}-lesson-${name}.png` }));
  await page.goto(url);
  await shot("0-offered");
  await page.locator("[data-learn]").click();
  const seen = new Set();
  let lesson = "";
  for (let i = 0; i < 200; i++) {
    await page.locator("[data-guide-next], [data-struggle-ok], [data-pass-yes], [data-pass]:enabled, [data-hand]:not([data-away]) [data-card]:enabled, .edge-choice, .piece-choice, [data-confirm]:enabled, [data-start]").first().waitFor();
    if (await page.locator("[data-start]").count()) break;
    lesson = await page.locator(".table").getAttribute("data-lesson");
    if (!lesson) throw new Error("the lesson is gone before its end");
    const guide = page.locator("[data-guide]");
    const said = await page.locator("[data-guide-text], .orders [data-prompt]").first().innerText();
    if (!said.trim()) throw new Error(`${lesson}: a step without words`);
    if (await guide.count()) {
      const step = `${lesson}-${String(Number(await guide.getAttribute("data-guide")) + 1).padStart(2, "0")}`;
      // The guide's card is whole on the screen, and under the bar with the other court.
      const fits = await guide.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top >= document.querySelector(".bar").getBoundingClientRect().bottom;
      });
      if (!fits) throw new Error(`${step}: the guide's card does not fit the screen`);
      if (!seen.has(step)) seen.add(step), await shot(step);
    }
    // While a card is played the lesson's words stand beside it, whole and on the screen with the buttons under them.
    // The card comes up from the hand, whose cards go on under the edge of the screen: it is looked at once it has arrived.
    await page.evaluate(() => Promise.all((document.querySelector(".risen")?.getAnimations() ?? []).map((a) => a.finished.catch(() => {}))));
    if ((await page.locator(".orders").count()) && !(await risen(page))) throw new Error(`${lesson}: the card or the words beside it do not fit the screen ("${said}")`);
    // What is asked for is tapped where it is: nothing may lie over it.
    const tap = async (target, name) => {
      await target.scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {});
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
      const look = () =>
        target.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
          const top = document.elementFromPoint(x, y);
          return { at: [x, y], over: top && (el.contains(top) || top.contains(el) || top.closest(".board")) ? "" : `${top?.tagName} ${top?.className}` };
        });
      let where = await look();
      if (where.over) await page.waitForTimeout(500), (where = await look());
      // A power struggle came up meanwhile: its popup is answered first.
      if (where.over.includes("backdrop") || where.over.includes("popup")) return;
      if (where.over) throw new Error(`${lesson}: ${name} is asked for and cannot be tapped: over it lies ${where.over} ("${said}")`);
      await page.mouse.click(...where.at);
    };
    const first = (q) => page.locator(q).first();
    const has = async (q) => (await page.locator(q).count()) > 0;
    if (await has("[data-struggle-ok]")) await tap(first("[data-struggle-ok]"), "Go on");
    else if (await has("[data-pass-yes]")) await tap(first("[data-pass-yes]"), "Pass");
    else if (await has("[data-guide-next]")) await tap(first("[data-guide-next]"), "Next");
    else if (await has(".edge-choice, .piece-choice")) {
      const offered = first(".edge-choice, .piece-choice");
      const region = await offered.getAttribute("data-region");
      if (!seen.has(`${lesson}-tap`)) seen.add(`${lesson}-tap`), await shot(`${lesson}-playing-a-card`);
      // A region is tapped on its name: the middle of its outline may lie outside it.
      await tap(region ? first(`[data-name="${region}"]`) : offered, region ?? (await offered.getAttribute("data-piece")));
    } else if (await has("[data-confirm]:enabled")) await tap(first("[data-confirm]"), "Confirm");
    else if (await has("[data-hand]:not([data-away]) [data-card]:enabled")) await tap(first("[data-hand] [data-card]:enabled"), "the card");
    else await tap(first("[data-pass]"), "Pass");
  }
  if (lesson !== "end" || !(await page.locator("[data-start]").count())) throw new Error("the lessons did not come to their end");
  // Both lessons are done: the start has the game as its main button, and the tutorial as a plain one.
  if (!(await page.locator("[data-lessons]").count()) || (await page.locator("[data-learn]").count())) throw new Error("after the lessons the start still offers them as to someone new");
  await page.locator("[data-lessons]").click();
  await shot("9-choose");
  if (errors.length) throw new Error(errors.join("; "));
  await page.close();
}

let failed = false;
// CHROME names another Chrome than the one Playwright installed.
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : {});
try {
  if (shots) mkdirSync("shots", { recursive: true });
  for (let i = 0; i < 40; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await Promise.all(SCREENS.map((s) => start(browser, s).then(() => lessons(browser, s)).then(() => cards(browser, s)).then(() => play(browser, s)).catch(async (e) => { for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `shots/failed-${p.viewportSize().width}.png` }).catch(() => {}); throw new Error(`${s.name}: ${e.message}`); })));
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
