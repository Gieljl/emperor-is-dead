import { FACTIONS, REGIONS } from "../engine/data";
import { GameState, afterEffect, applyMove, effectsOf, newGame, summonsOf } from "../engine/engine";
import { makeRng } from "../engine/rng";
import { inside } from "../map/geometry";
import { shapeOf } from "../map/draw";
import { STEP, placesOf } from "../map/places";
import { Scene, between, laidOut, moved } from "./scene";

const HAND: [number, number] = [500, 1500];
const COURT: [number, number] = [1200, 100];
const SUPPLY: [number, number] = [0, 1500];
const step = (scene: Scene, s: GameState) => moved(scene, s, () => HAND, () => COURT, () => SUPPLY);
/** Every follower of the rules is one piece, and no two pieces of a region lie on one place. */
function sound(scene: Scene) {
  for (const r of REGIONS) {
    const here = scene.pieces.filter((p) => p.region === r);
    for (const f of FACTIONS) expect(here.filter((p) => p.faction === f).length).toBe(scene.state.regions[r].result ? 0 : scene.state.regions[r].followers[f]);
    if (here.length <= placesOf(r).length) expect(new Set(here.map((p) => p.slot)).size).toBe(here.length);
  }
  expect(new Set(scene.pieces.map((p) => p.id)).size).toBe(scene.pieces.length);
}

describe("the places of the pieces", () => {
  it("every region has room for 12 pieces, inside its borders and apart", () => {
    for (const r of REGIONS) {
      const places = placesOf(r);
      expect(places.length, r).toBeGreaterThanOrEqual(12);
      for (const p of places) expect(inside([p.x, p.y], shapeOf(r))).toBe(true);
      for (const a of places) for (const b of places) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(STEP * 0.7);
    }
  });
});

describe("the pieces on the map", () => {
  it("a placed follower comes from the hand, and the others stay where they lie", () => {
    const s = newGame(2, 3);
    const before = laidOut(s);
    sound(before);
    const effect = effectsOf(s, 0, "assemble")[0];
    const after = step(before, afterEffect(s, effect));
    sound(after);
    const born = after.pieces.filter((p) => p.from);
    expect(born).toHaveLength(3);
    for (const p of born) expect(p.from).toEqual(HAND);
    for (const p of before.pieces) expect(after.pieces.find((q) => q.id === p.id)).toMatchObject({ x: p.x, y: p.y });
  });
  it("a swapped follower moves from its region, and a summoned one goes to the court", () => {
    const s = newGame(2, 3);
    const before = laidOut(s);
    const swap = effectsOf(s, 0, "manoeuvre").find((e) => e.t === "swap" && e.give !== e.take[0]);
    if (swap?.t !== "swap") throw new Error("no swap");
    const swapped = step(before, afterEffect(s, swap));
    sound(swapped);
    const born = swapped.pieces.filter((p) => p.from);
    expect(born).toHaveLength(2);
    for (const p of born) expect(before.pieces.some((q) => q.faction === p.faction && q.x === p.from![0] && q.y === p.from![1])).toBe(true);
    // They slid over the map: the screen draws the line of the swap for them.
    expect(born.every((p) => p.slid)).toBe(true);
    expect(swapped.gone).toHaveLength(0);
    const summon = summonsOf(swapped.state)[0];
    const done = step(swapped, applyMove(s, { t: "play", seat: 0, card: "manoeuvre", effect: swap, summon }));
    sound(done);
    expect(done.gone).toMatchObject([{ faction: summon.faction, to: COURT, kind: "court" }]);
    expect(done.pieces.some((p) => p.from)).toBe(false);
  });
  it("shows a whole move in two steps: the card first, then the follower to the court", () => {
    const s = newGame(2, 3);
    const effect = effectsOf(s, 0, "manoeuvre").find((e) => e.t === "swap" && e.give !== e.take[0])!;
    const summon = summonsOf(afterEffect(s, effect))[0];
    const next = applyMove(s, { t: "play", seat: 0, card: "manoeuvre", effect, summon });
    expect(between(s, next)).toEqual(afterEffect(s, effect));
    // Nothing lies between a position and itself, a pass, or a position that is not the one before.
    expect(between(next, next)).toBeNull();
    expect(between(s, applyMove(s, { t: "pass", seat: 0 }))).toBeNull();
    expect(between(newGame(2, 4), next)).toBeNull();
    const negotiate = effectsOf(s, 0, "negotiate")[0];
    const after = applyMove(s, { t: "play", seat: 0, card: "negotiate", effect: negotiate, summon });
    expect(between(s, after)?.order).toEqual(after.order);
  });
  it("after a power struggle the disc is new and the followers go to the supply", () => {
    let s = newGame(2, 3);
    const before = laidOut(s);
    s = applyMove(applyMove(s, { t: "pass", seat: 0 }), { t: "pass", seat: 1 });
    const after = step(before, s);
    sound(after);
    expect(after.cleared).toEqual([s.order[0]]);
    expect(after.gone).toHaveLength(4);
    for (const g of after.gone) expect(g).toMatchObject({ kind: "supply", to: SUPPLY });
  });
  it("keeps every follower as one piece through whole games, also past struggles", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = makeRng(seed);
      const pick = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];
      let s = newGame(2 + (seed % 3), seed);
      let scene = laidOut(s);
      while (!s.result) {
        const hand = s.players[s.turn].hand;
        if (!hand.length || rng() < 0.4) s = applyMove(s, { t: "pass", seat: s.turn });
        else {
          const card = pick(hand);
          const effect = pick(effectsOf(s, s.turn, card));
          s = applyMove(s, { t: "play", seat: s.turn, card, effect, summon: pick(summonsOf(afterEffect(s, effect))) ?? null });
        }
        scene = step(scene, s);
        sound(scene);
      }
    }
  });

  it("of pieces that are alike, the one that was tapped is the one that leaves", () => {
    const start = newGame(2, 7);
    const scene = laidOut(start);
    const r = REGIONS.find((x) => FACTIONS.some((f) => start.regions[x].followers[f] >= 3))!;
    const f = FACTIONS.find((x) => start.regions[r].followers[x] >= 3)!;
    const alike = scene.pieces.filter((p) => p.region === r && p.faction === f);
    const next: GameState = JSON.parse(JSON.stringify(start));
    next.regions[r].followers[f]--;
    // Without a tap the last of them goes; with one, that one.
    expect(step(scene, next).gone.map((g) => g.id)).toEqual([alike.at(-1)!.id]);
    for (const tap of alike) {
      const after = moved(scene, next, () => HAND, () => COURT, () => SUPPLY, [tap.id]);
      expect(after.gone.map((g) => g.id)).toEqual([tap.id]);
      expect(after.pieces.filter((p) => p.region === r && p.faction === f).map((p) => p.id)).toEqual(alike.filter((p) => p !== tap).map((p) => p.id));
      sound(after);
    }
  });
});
