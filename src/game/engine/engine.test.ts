import { BORDERS, CardId, Faction, NEIGHBORS, REGIONS, RegionId, STARTING_HAND } from "./data";
import { Count, Effect, GameState, Move, afterEffect, applyMove, effectsOf, newGame, rankFactions, summonsOf, supportRegions, total } from "./engine";

const c = (scottish = 0, welsh = 0, english = 0): Count => ({ scottish, welsh, english });
const pass = (s: GameState) => applyMove(s, { t: "pass", seat: s.turn });
const passAll = (s: GameState) => s.players.reduce((x) => pass(x), s);
const play = (s: GameState, card: CardId, effect: Effect, summon: Move extends infer M ? (M extends { summon: infer S } ? S : never) : never) =>
  applyMove(s, { t: "play", seat: s.turn, card, effect, summon });

/** A board to test with: only the followers named, the rest of the regions empty, plenty in the supply. */
function board(followers: Partial<Record<RegionId, Count>>, change: (s: GameState) => void = () => {}, players = 2): GameState {
  const s = newGame(players, 1);
  for (const r of REGIONS) s.regions[r].followers = followers[r] ?? c();
  s.supply = c(9, 9, 9);
  s.order = [...REGIONS];
  change(s);
  return s;
}

/** Ready for its last struggle: the results so far, in the order of the regions. */
function lastStruggle(results: (Faction | "unstable")[], courts: Count[], change: (s: GameState) => void = () => {}): GameState {
  return board(
    { devon: c(1) },
    (s) => {
      results.forEach((r, i) => (s.regions[REGIONS[i]].result = r));
      s.struggle = results.length;
      courts.forEach((court, i) => (s.players[i].court = court));
      change(s);
    },
    courts.length,
  );
}

describe("setup", () => {
  it.each([
    [2, 48, 12],
    [3, 54, 16],
    [4, 54, 14],
  ])("with %i players uses %i followers and leaves %i in the supply", (n, all, supply) => {
    const s = newGame(n, 7);
    for (const r of REGIONS) expect(total(s.regions[r].followers)).toBe(4);
    for (const p of s.players) expect([total(p.court), p.hand]).toEqual([2, STARTING_HAND]);
    expect(total(s.supply)).toBe(supply);
    expect(32 + 2 * n + supply).toBe(all);
    expect(s.regions.moray.followers.scottish).toBeGreaterThanOrEqual(2);
    expect(s.regions.gwynedd.followers.welsh).toBeGreaterThanOrEqual(2);
    expect(s.regions.essex.followers.english).toBeGreaterThanOrEqual(2);
    expect([...s.order].sort()).toEqual([...REGIONS].sort());
  });
  it("is the same for the same seed only", () => {
    expect(newGame(3, 5)).toEqual(newGame(3, 5));
    expect(newGame(3, 5)).not.toEqual(newGame(3, 6));
  });
  it("takes 2 to 4 players", () => expect(() => newGame(5, 1)).toThrow());
  it("has 13 borders, each both ways", () => {
    expect(BORDERS).toHaveLength(13);
    for (const [a, b] of BORDERS) expect(NEIGHBORS[a].includes(b) && NEIGHBORS[b].includes(a)).toBe(true);
    expect(NEIGHBORS.moray).toEqual(["strathclyde"]);
  });
});

describe("turns", () => {
  it("go round, and only the player whose turn it is may move", () => {
    const s = newGame(3, 1, 2);
    expect(s.turn).toBe(2);
    expect(pass(s).turn).toBe(0);
    expect(() => applyMove(s, { t: "pass", seat: 0 })).toThrow("not your turn");
  });
  it("a struggle comes when all pass in a row, and an action starts the count again", () => {
    let s = pass(newGame(2, 1));
    const effect = effectsOf(s, 1, "negotiate")[0];
    s = play(s, "negotiate", effect, summonsOf(s)[0]);
    s = pass(s);
    expect(s.struggle).toBe(0);
    s = pass(s);
    expect([s.struggle, s.passes, s.turn]).toEqual([1, 0, 0]);
    expect(pass(s).struggle).toBe(1);
  });
  it("a card can be played once", () => {
    let s = newGame(2, 1);
    s = pass(play(s, "negotiate", effectsOf(s, 0, "negotiate")[0], summonsOf(s)[0]));
    expect(s.players[0].hand).toHaveLength(7);
    expect(() => play(s, "negotiate", effectsOf(s, 0, "negotiate")[0], summonsOf(s)[0])).toThrow("do not have");
  });
  it("leaves the state it was given alone", () => {
    const s = newGame(2, 1);
    const before = JSON.stringify(s);
    play(s, "assemble", effectsOf(s, 0, "assemble")[0], summonsOf(s)[0]);
    expect(JSON.stringify(s)).toBe(before);
  });
  it("accepts a move whose keys come in another order", () => {
    const s = board({ moray: c(1) });
    expect(() => play(s, "scottishSupport", { put: [{ n: 2, faction: "scottish", region: "strathclyde" }], t: "place" }, { faction: "scottish", region: "moray" })).not.toThrow();
  });
});

describe("summoning", () => {
  it("takes a follower from any region, also one the card had nothing to do with", () => {
    const s = board({ devon: c(0, 1) });
    s.players[0].court = c();
    const next = play(s, "scottishSupport", effectsOf(s, 0, "scottishSupport")[0], { region: "devon", faction: "welsh" });
    expect(next.players[0].court).toEqual(c(0, 1));
    expect(next.regions.devon.followers).toEqual(c());
  });
  it("can take a follower the card has just placed", () => {
    const s = board({});
    expect(() => play(s, "scottishSupport", effectsOf(s, 0, "scottishSupport")[0], { region: "strathclyde", faction: "scottish" })).not.toThrow();
  });
  it("is a must, and the follower has to be there", () => {
    const s = board({ devon: c(0, 1) });
    const e = effectsOf(s, 0, "negotiate")[0];
    expect(() => play(s, "negotiate", e, null)).toThrow("summon");
    expect(() => play(s, "negotiate", e, { region: "devon", faction: "english" })).toThrow("summon");
  });
  it("is skipped when the board is empty", () => {
    const s = board({});
    expect(() => play(s, "manoeuvre", { t: "none" }, null)).not.toThrow();
  });
  it("still happens after a card without effect", () => {
    const s = board({ devon: c(0, 1) });
    expect(effectsOf(s, 0, "manoeuvre")).toEqual([{ t: "none" }]);
    expect(() => play(s, "manoeuvre", { t: "none" }, null)).toThrow("summon");
    expect(play(s, "manoeuvre", { t: "none" }, { region: "devon", faction: "welsh" }).players[0].played).toEqual(["manoeuvre"]);
  });
});

describe("power struggles", () => {
  it("give the region to the faction with the most followers, who go back to the supply", () => {
    const s = passAll(board({ moray: c(2, 1, 1) }));
    expect(s.regions.moray).toEqual({ followers: c(), result: "scottish" });
    expect(s.supply).toEqual(c(11, 10, 10));
  });
  it.each([
    ["a tie", c(2, 2, 1)],
    ["no followers", c()],
  ])("leave it unstable with %s", (_, followers) => expect(passAll(board({ moray: followers })).regions.moray.result).toBe("unstable"));
  it("a tie for second place does not matter", () => expect(passAll(board({ moray: c(1, 1, 2) })).regions.moray.result).toBe("english"));
  it("follow the order of the region cards", () => {
    const s = board({}, (x) => (x.order = [...REGIONS].reverse()));
    expect(passAll(s).regions.devon.result).toBe("unstable");
  });
});

describe("Support cards", () => {
  it("reach regions next to the home region while it has no disc, but not that region itself", () => {
    expect(supportRegions(board({}), "scottish")).toEqual(["strathclyde"]);
    expect(supportRegions(board({}), "welsh")).toEqual(["lancaster", "warwick", "devon"]);
    expect(supportRegions(board({}), "english")).toEqual(["northumbria", "warwick", "devon"]);
  });
  it("reach regions next to one the faction controls, the home region too", () => {
    const s = board({}, (x) => (x.regions.strathclyde.result = "scottish"));
    expect(supportRegions(s, "scottish")).toEqual(["moray", "lancaster", "northumbria"]);
  });
  it("do nothing once the home region is lost and no other is controlled", () => {
    const s = board({}, (x) => (x.regions.moray.result = "unstable"));
    expect(effectsOf(s, 0, "scottishSupport")).toEqual([{ t: "none" }]);
  });
  it("place both followers in one region, or the one there is", () => {
    const s = board({});
    expect(afterEffect(s, effectsOf(s, 0, "scottishSupport")[0]).regions.strathclyde.followers).toEqual(c(2));
    s.supply.scottish = 1;
    expect(afterEffect(s, effectsOf(s, 0, "scottishSupport")[0]).regions.strathclyde.followers).toEqual(c(1));
    s.supply.scottish = 0;
    expect(effectsOf(s, 0, "scottishSupport")).toEqual([{ t: "none" }]);
  });
});

describe("Assemble", () => {
  it("places one follower of each faction, in the same or different regions", () => {
    const s = board({});
    const all = effectsOf(s, 0, "assemble");
    expect(all).toHaveLength(8 * 8 * 8);
    for (const e of all.slice(0, 50)) expect(afterEffect(s, e).supply).toEqual(c(8, 8, 8));
  });
  it("skips a faction the supply does not have, and regions with a disc", () => {
    const s = board({}, (x) => {
      x.supply = c(0, 1, 4);
      x.regions.moray.result = "welsh";
      x.regions.devon.result = "unstable";
    });
    const all = effectsOf(s, 0, "assemble");
    expect(all).toHaveLength(6 * 6);
    expect(JSON.stringify(all)).not.toMatch(/scottish|moray|devon/);
    s.supply = c();
    expect(effectsOf(s, 0, "assemble")).toEqual([{ t: "none" }]);
  });
});

describe("Negotiate", () => {
  it("swaps two region cards and puts a disc on one of them", () => {
    const s = afterEffect(board({}), { t: "negotiate", swap: ["moray", "devon"], disc: "devon" });
    expect([s.order[0], s.order[7], s.negotiated]).toEqual(["devon", "moray", ["devon"]]);
  });
  it("leaves alone cards that are face down or have a disc", () => {
    const s = board({}, (x) => {
      x.struggle = 5;
      x.negotiated = ["devon"];
    });
    expect(effectsOf(s, 0, "negotiate").map((e) => e.t === "negotiate" && [...e.swap, e.disc])).toEqual([
      ["warwick", "essex", "warwick"],
      ["warwick", "essex", "essex"],
    ]);
    s.negotiated.push("essex");
    expect(effectsOf(s, 0, "negotiate")).toEqual([{ t: "none" }]);
  });
});

describe("Manoeuvre", () => {
  it("swaps two followers between any two regions, also of the same faction", () => {
    const s = board({ moray: c(1), devon: c(1, 1) });
    const all = effectsOf(s, 0, "manoeuvre");
    expect(all).toHaveLength(2);
    expect(afterEffect(s, all[1]).regions.moray.followers).toEqual(c(0, 1));
  });
  it("does nothing with followers in one region only", () => expect(effectsOf(board({ moray: c(2, 2) }), 0, "manoeuvre")).toEqual([{ t: "none" }]));
  it("does not take followers from a region with a disc into account", () => {
    const s = board({ moray: c(1), devon: c(1) }, (x) => (x.regions.devon.result = "scottish"));
    expect(effectsOf(s, 0, "manoeuvre")).toEqual([{ t: "none" }]);
  });

  const first: Effect = { t: "swap", from: "moray", to: "devon", give: "scottish", take: ["welsh"] };
  const back: Effect = { t: "swap", from: "moray", to: "devon", give: "welsh", take: ["scottish"] };
  const start = () => board({ moray: c(2), devon: c(0, 2), essex: c(0, 0, 3) });
  const summon = { region: "essex", faction: "english" } as const;

  it("may not undo another player's Manoeuvre, not even after a pass or a struggle", () => {
    const s = play(start(), "manoeuvre", first, summon);
    expect(effectsOf(s, 1, "manoeuvre")).not.toContainEqual(back);
    expect(() => play(s, "manoeuvre", back, summon)).toThrow("like that");
    // In a game for three the other two can still pass before the third plays.
    const three = pass(play(board({ moray: c(2), devon: c(0, 2), essex: c(0, 0, 3) }, undefined, 3), "manoeuvre", first, summon));
    expect(effectsOf(three, 2, "manoeuvre")).not.toContainEqual(back);
  });
  it("may once another action came between", () => {
    let s = play(board({ moray: c(2), devon: c(0, 2), essex: c(0, 0, 3) }, undefined, 3), "manoeuvre", first, summon);
    s = play(s, "negotiate", effectsOf(s, 1, "negotiate")[0], summon);
    expect(effectsOf(s, 2, "manoeuvre")).toContainEqual(back);
  });
  it("may swap like for like after another player did: there is nothing to undo", () => {
    const like: Effect = { t: "swap", from: "moray", to: "devon", give: "scottish", take: ["scottish"] };
    const s = play(board({ moray: c(2), devon: c(2), essex: c(0, 0, 3) }), "manoeuvre", like, summon);
    expect(effectsOf(s, 1, "manoeuvre")).toContainEqual(like);
  });
});

describe("Outmanoeuvre", () => {
  it("swaps one follower for two in a bordering region", () => {
    const s = board({ moray: c(1), strathclyde: c(0, 1, 1), devon: c(0, 4) });
    expect(effectsOf(s, 0, "outmanoeuvre")).toEqual([{ t: "swap", from: "moray", to: "strathclyde", give: "scottish", take: ["welsh", "english"] }]);
    const after = afterEffect(s, effectsOf(s, 0, "outmanoeuvre")[0]);
    expect([after.regions.moray.followers, after.regions.strathclyde.followers]).toEqual([c(0, 1, 1), c(1)]);
  });
  it("goes one for one only when no full swap exists anywhere", () => {
    const s = board({ moray: c(1), strathclyde: c(0, 1) });
    expect(effectsOf(s, 0, "outmanoeuvre")).toEqual([{ t: "swap", from: "moray", to: "strathclyde", give: "scottish", take: ["welsh"] }]);
  });
  it("does nothing without followers in two bordering regions", () => expect(effectsOf(board({ moray: c(3), devon: c(3) }), 0, "outmanoeuvre")).toEqual([{ t: "none" }]));
  it("may not undo another player's Outmanoeuvre", () => {
    const s = board({ moray: c(1), strathclyde: c(0, 1, 1), devon: c(0, 4) });
    const next = play(s, "outmanoeuvre", effectsOf(s, 0, "outmanoeuvre")[0], { region: "devon", faction: "welsh" });
    const back: Effect = { t: "swap", from: "strathclyde", to: "moray", give: "scottish", take: ["welsh", "english"] };
    expect(effectsOf(next, 1, "outmanoeuvre")).not.toContainEqual(back);
    next.lastAction!.card = "assemble";
    expect(effectsOf(next, 1, "outmanoeuvre")).toContainEqual(back);
  });
});

describe("invasion", () => {
  const twoUnstable: ("unstable" | Faction)[] = ["unstable", "unstable", "scottish"];
  const third = (courts: Count[], change: (s: GameState) => void = () => {}) =>
    passAll(
      lastStruggle(twoUnstable, courts, (s) => {
        s.regions.northumbria.followers = c(1, 1);
        change(s);
      }),
    ).result;

  it("comes at once with the third unstable region, and the most complete sets win", () => {
    expect(third([c(9, 9, 1), c(2, 2, 2)])).toEqual({ by: "invasion", winners: [1], ranking: null, decidedBy: "sets" });
  });
  it("on a tie goes to the tied player who last played a card", () => {
    const tie = third([c(1, 1, 1), c(1, 1, 5), c(0, 9, 9)], (s) => (s.lastPlayed = [4, 5, 6]));
    expect(tie).toMatchObject({ winners: [1], decidedBy: "lastPlayed" });
  });
  it("is shared when nobody played a card", () => expect(third([c(), c()])).toMatchObject({ winners: [0, 1], decidedBy: "shared" }));
  it("with four players adds up the courts of a team", () => {
    expect(third([c(2), c(1, 1, 1), c(0, 2, 2), c()])).toMatchObject({ winners: [0, 2], decidedBy: "sets" });
  });
});

describe("coronation", () => {
  // Scottish 4 with Devon, Welsh 2, English 2: the English won theirs last.
  const seven: Faction[] = ["scottish", "scottish", "scottish", "welsh", "welsh", "english", "english"];
  const end = (courts: Count[], change?: (s: GameState) => void) => passAll(lastStruggle(seven, courts, change)).result;

  it("ranks the factions by regions, then by the last struggle won", () => {
    expect(end([c(2), c(1)])).toEqual({ by: "coronation", winners: [0], ranking: ["scottish", "english", "welsh"], decidedBy: "followers" });
  });
  it("looks at the order of the struggles, not at the regions' names", () => {
    const s = lastStruggle(seven, [c(), c()], (x) => (x.order = ["moray", "strathclyde", "lancaster", "warwick", "essex", "northumbria", "gwynedd", "devon"]));
    expect(rankFactions(s)).toEqual(["scottish", "welsh", "english"]);
  });
  it("then the most followers of the second faction", () => expect(end([c(2, 9, 0), c(2, 0, 1)])).toMatchObject({ winners: [1], decidedBy: "secondFaction" }));
  it("then who first played all their cards, among the tied players", () => {
    expect(end([c(2), c(2), c(1)], (s) => (s.emptied = [2, 1, 0]))).toMatchObject({ winners: [1], decidedBy: "firstEmpty" });
  });
  it("is shared by the tied players when none of them did", () => {
    expect(end([c(2), c(2), c(1)], (s) => (s.emptied = [2]))).toMatchObject({ winners: [0, 1], decidedBy: "shared" });
  });
  it("skips the second faction when two have no region at all", () => {
    const s = lastStruggle(Array(7).fill("scottish"), [c(1, 5), c(1, 0, 5)]);
    expect(passAll(s).result).toMatchObject({ ranking: ["scottish"], decidedBy: "shared" });
  });
  it("with four players counts each player alone, and the teammate wins too", () => {
    expect(end([c(2), c(3), c(2), c()])).toMatchObject({ winners: [1, 3], decidedBy: "followers" });
  });
  it("a tie between teammates is no tie", () => expect(end([c(3), c(2), c(3), c()])).toMatchObject({ winners: [0, 2], decidedBy: "followers" }));
  it("a team has played all its cards once both players have", () => {
    expect(end([c(2), c(2), c(), c()], (s) => (s.emptied = [0, 1, 3, 2]))).toMatchObject({ winners: [1, 3], decidedBy: "firstEmpty" });
  });
});
