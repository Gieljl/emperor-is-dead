import { effectsOf, summonsOf, afterEffect, Move } from "../../src/game/engine/engine";
import { CLOCK_MS, FINISHED_TTL, INVITE_TTL, Match, MatchError, createMatch, expired, invitePreview, joinMatch, nextAlarm, play, resign, seatOf, setStanding, stateOf, statusOf, summaryOf, timeouts, viewOf } from "./match";

const T0 = 1_000_000;
const waiting = (clock: "realtime" | "async" = "realtime", hostSeat = 0): Match =>
  createMatch({ id: "game01", clock, hostSeat, hostToken: "host", hostName: "  Giel  ", invites: ["key0", "key1"], seed: 7, now: T0 });
const started = (clock: "realtime" | "async" = "realtime"): Match => {
  const m = waiting(clock);
  joinMatch(m, "key1", "guest", "Sanne", T0 + 5);
  return m;
};
/** The first card in hand, carried out the first way the rules allow. */
const card = (m: Match, seat: number): Move => {
  const s = stateOf(m);
  const id = s.players[seat].hand[0];
  const effect = effectsOf(s, seat, id)[0];
  return { t: "play", seat, card: id, effect, summon: summonsOf(afterEffect(s, effect))[0] ?? null };
};
const pass = (seat: number): Move => ({ t: "pass", seat });

describe("an invite", () => {
  it("waits for the friend, who sees who asks and at what pace", () => {
    const m = waiting("async");
    expect(statusOf(m)).toBe("waiting");
    expect(invitePreview(m, "key1")).toEqual({ clock: "async", names: ["Giel", null], seat: 1 });
    expect(() => invitePreview(m, "key0")).toThrow(MatchError);
    expect(() => invitePreview(m, "")).toThrow(MatchError);
  });

  it("starts the game and the clock when it is accepted, and works only once", () => {
    const m = started();
    expect(statusOf(m)).toBe("playing");
    expect(m.deadline).toBe(T0 + 5 + CLOCK_MS.realtime);
    expect(viewOf(m, 1).names).toEqual(["Giel", "Sanne"]);
    expect(() => joinMatch(m, "key1", "third", "Eve", T0 + 9)).toThrow("used");
    expect(seatOf(m, "guest")).toBe(1);
    expect(() => seatOf(m, "third")).toThrow(MatchError);
    expect(() => seatOf(m, null)).toThrow(MatchError);
  });

  it("gives the host either seat", () => {
    const m = waiting("realtime", 1);
    expect(seatOf(m, "host")).toBe(1);
    expect(joinMatch(m, "key0", "guest", null, T0)).toBe(0);
  });

  it("is thrown away after a week, a finished game after thirty days", () => {
    const m = waiting();
    expect(nextAlarm(m)).toBe(T0 + INVITE_TTL);
    expect(expired(m, T0 + INVITE_TTL - 1)).toBe(false);
    expect(expired(m, T0 + INVITE_TTL)).toBe(true);
    const on = started();
    expect(expired(on, T0 + 10 * INVITE_TTL)).toBe(false);
    resign(on, 0, T0 + 50);
    expect(nextAlarm(on)).toBe(T0 + 50 + FINISHED_TTL);
    expect(expired(on, T0 + 50 + FINISHED_TTL)).toBe(true);
  });
});

describe("a turn", () => {
  it("is checked by the rules, and only taken by whose turn it is", () => {
    const m = started();
    expect(() => play(m, 1, pass(1), T0 + 10)).toThrow("not your turn");
    expect(() => play(m, 1, pass(0), T0 + 10)).toThrow("not your turn");
    const bad = { ...card(m, 0), summon: null } as Move;
    expect(() => play(m, 0, bad, T0 + 10)).toThrow(MatchError);
    expect(m.moves).toHaveLength(0);
    play(m, 0, card(m, 0), T0 + 10);
    expect(m.moves).toHaveLength(1);
    expect(stateOf(m).turn).toBe(1);
  });

  it("gives the next player a full clock", () => {
    const m = started();
    play(m, 0, pass(0), T0 + 1000);
    expect(m.deadline).toBe(T0 + 1000 + CLOCK_MS.realtime);
    expect(summaryOf(m, 1).myTurn).toBe(true);
    expect(summaryOf(m, 0).myTurn).toBe(false);
  });

  it("cannot be taken before the friend has joined, or after the end", () => {
    const m = waiting();
    expect(() => play(m, 0, pass(0), T0)).toThrow("not started");
    const on = started();
    resign(on, 1, T0 + 9);
    expect(() => play(on, 0, pass(0), T0 + 10)).toThrow("over");
    expect(() => resign(on, 0, T0 + 10)).toThrow("over");
  });
});

describe("passing on", () => {
  it("passes at once on your turn, and again until a region is decided", () => {
    const m = started();
    setStanding(m, 0, true, T0 + 10);
    expect(m.moves).toEqual([pass(0)]);
    expect(viewOf(m, 0).standing).toBe(true);
    // The other passes too: the region is decided, and passing on stops.
    play(m, 1, pass(1), T0 + 20);
    const s = stateOf(m);
    expect(s.struggle).toBe(1);
    expect(viewOf(m, 0).standing).toBe(false);
    expect(m.moves).toHaveLength(2);
    expect(s.turn).toBe(0);
  });

  it("answers the passes of the other while waiting", () => {
    const m = started();
    play(m, 0, card(m, 0), T0 + 10);
    setStanding(m, 0, true, T0 + 11);
    // Not my turn: nothing is passed yet, and the other's clock runs on.
    expect(m.moves).toHaveLength(1);
    expect(m.deadline).toBe(T0 + 10 + CLOCK_MS.realtime);
    play(m, 1, pass(1), T0 + 20);
    expect(m.moves.slice(1)).toEqual([pass(1), pass(0)]);
    expect(stateOf(m).struggle).toBe(1);
  });

  it("stops when someone plays a card", () => {
    const m = started();
    setStanding(m, 0, true, T0 + 10);
    play(m, 1, card(m, 1), T0 + 20);
    expect(viewOf(m, 0).standing).toBe(false);
    expect(stateOf(m).turn).toBe(0);
    expect(m.moves).toHaveLength(2);
  });

  it("can be stopped", () => {
    const m = started();
    play(m, 0, card(m, 0), T0 + 10);
    setStanding(m, 0, true, T0 + 11);
    setStanding(m, 0, false, T0 + 12);
    play(m, 1, pass(1), T0 + 20);
    expect(stateOf(m).turn).toBe(0);
    expect(m.moves).toHaveLength(2);
  });

  it("is done for a player without cards, to the end of the game", () => {
    const m = started();
    // Both play every card they have, then nobody is asked again.
    for (let i = 0; i < 16; i++) play(m, i % 2, card(m, i % 2), T0 + 100 + i);
    expect(statusOf(m)).toBe("over");
    expect(m.result).toMatchObject({ by: "game", winners: stateOf(m).result!.winners });
    expect(m.deadline).toBeNull();
    expect(m.moves.slice(16).every((x) => x.t === "pass")).toBe(true);
    expect(stateOf(m).result).not.toBeNull();
  });
});

describe("the end", () => {
  it("comes when a player resigns: the other wins", () => {
    const m = started();
    resign(m, 0, T0 + 10);
    expect(m.result).toEqual({ by: "resign", winners: [1], seat: 0, at: T0 + 10 });
    expect(summaryOf(m, 1).won).toBe(true);
    expect(summaryOf(m, 0).won).toBe(false);
  });

  it("comes when the time of the player on turn runs out", () => {
    const m = started("async");
    play(m, 0, pass(0), T0 + 10);
    expect(timeouts(m, T0 + 10 + CLOCK_MS.async - 1)).toBe(false);
    expect(timeouts(m, T0 + 10 + CLOCK_MS.async)).toBe(true);
    expect(m.result).toMatchObject({ by: "timeout", winners: [0], seat: 1 });
    expect(timeouts(m, T0 + 10 + 2 * CLOCK_MS.async)).toBe(false);
  });

  it("does not come for an invite that waits", () => {
    expect(timeouts(waiting(), T0 + CLOCK_MS.async * 3)).toBe(false);
  });
});

describe("what a player gets", () => {
  it("is the start and the moves, with a version that goes up", () => {
    const m = started();
    const before = viewOf(m, 0);
    play(m, 0, pass(0), T0 + 10);
    const after = viewOf(m, 1);
    expect(after.version).toBeGreaterThan(before.version);
    expect(after).toMatchObject({ id: "game01", seat: 1, clock: "realtime", status: "playing", seed: 7, moves: [pass(0)] });
    expect(JSON.stringify(after)).not.toContain("host");
    expect(JSON.stringify(after)).not.toContain("guest");
  });
});
