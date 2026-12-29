import { effectsOf, summonsOf, afterEffect, Move } from "../../src/game/engine/engine";
import { CHAT_BURST, CHAT_KEEP, CHAT_MAX, CLOCK_MS, FINISHED_TTL, INVITE_TTL, Match, MatchError, PUSH_MAX, WARN_BEFORE, addPush, chatNotice, createMatch, dropPush, dueWarning, expired, invitePreview, joinMatch, nextAlarm, notice, openSeat, play, rematchOptions, resign, say, seatOf, setStanding, stateOf, statusOf, summaryOf, takeSeat, testable, timeouts, viewOf, warningNotice } from "./match";

const T0 = 1_000_000;
const waiting = (clock: "realtime" | "async" = "realtime", hostSeat = 0, players = 2): Match =>
  createMatch({ id: "game01", clock, players, hostSeat, hostToken: "host", hostName: "  Giel  ", invite: "key", seed: 7, now: T0 });
const NAMES = ["Sanne", "Noor", "Daan"];
const started = (clock: "realtime" | "async" = "realtime", players = 2): Match => {
  const m = waiting(clock, 0, players);
  for (let i = 1; i < players; i++) joinMatch(m, "key", `guest${i}`, NAMES[i - 1], T0 + 5);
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
    expect(invitePreview(m, "key")).toEqual({ clock: "async", names: ["Giel", null], taken: [true, false], seat: 1 });
    expect(() => invitePreview(m, "other")).toThrow(MatchError);
    expect(() => invitePreview(m, "")).toThrow(MatchError);
  });

  it("starts the game and the clock when it is accepted, and works only once", () => {
    const m = started();
    expect(statusOf(m)).toBe("playing");
    expect(m.deadline).toBe(T0 + 5 + CLOCK_MS.realtime);
    expect(viewOf(m, 1).names).toEqual(["Giel", "Sanne"]);
    expect(() => joinMatch(m, "key", "third", "Eve", T0 + 9)).toThrow("used");
    expect(viewOf(m, 0).invite).toBeNull();
    expect(seatOf(m, "guest1")).toBe(1);
    expect(() => seatOf(m, "third")).toThrow(MatchError);
    expect(() => seatOf(m, null)).toThrow(MatchError);
  });

  it("gives the host either seat", () => {
    const m = waiting("realtime", 1);
    expect(seatOf(m, "host")).toBe(1);
    expect(joinMatch(m, "key", "guest", null, T0)).toBe(0);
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
    expect(timeouts(m, T0 + 10 + CLOCK_MS.async - 1)).toBeNull();
    expect(timeouts(m, T0 + 10 + CLOCK_MS.async)).toBe(1);
    expect(m.result).toMatchObject({ by: "timeout", winners: [0], seat: 1 });
    expect(timeouts(m, T0 + 10 + 2 * CLOCK_MS.async)).toBeNull();
  });

  it("does not come for an invite that waits", () => {
    expect(timeouts(waiting(), T0 + CLOCK_MS.async * 3)).toBeNull();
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

describe("a table for three or four", () => {
  it("starts when every seat is taken, each from the same link", () => {
    const m = waiting("realtime", 1, 3);
    expect(joinMatch(m, "key", "a", "Sanne", T0 + 1)).toBe(0);
    expect(statusOf(m)).toBe("waiting");
    expect(viewOf(m, 0)).toMatchObject({ taken: [true, true, false], invite: "key", names: ["Sanne", "Giel", null] });
    expect(() => play(m, 0, pass(0), T0 + 2)).toThrow("not started");
    expect(joinMatch(m, "key", "b", "Noor", T0 + 3)).toBe(2);
    expect(statusOf(m)).toBe("playing");
    expect(stateOf(m).players).toHaveLength(3);
  });

  it("is for 2, 3 or 4", () => {
    expect(() => waiting("realtime", 0, 5)).toThrow("2, 3 or 4");
    expect(() => waiting("realtime", 3, 3)).toThrow("seat");
  });

  it("goes on when one gives up: that seat passes from then on", () => {
    const m = started("realtime", 3);
    resign(m, 0, T0 + 10);
    expect(m.result).toBeNull();
    expect(viewOf(m, 1).left).toEqual(["resign", null, null]);
    // It was their turn: the pass is made for them.
    expect(m.moves).toEqual([pass(0)]);
    play(m, 1, card(m, 1), T0 + 20);
    play(m, 2, card(m, 2), T0 + 30);
    expect(m.moves.at(-1)).toEqual(pass(0));
    expect(stateOf(m).turn).toBe(1);
    expect(() => play(m, 0, pass(0), T0 + 40)).toThrow("left");
    expect(() => resign(m, 0, T0 + 40)).toThrow("left");
    expect(summaryOf(m, 0)).toMatchObject({ status: "over", won: false, myTurn: false });
    expect(summaryOf(m, 1)).toMatchObject({ status: "playing", myTurn: true });
  });

  it("goes on when one runs out of time, and ends when only one is left", () => {
    const m = started("realtime", 3);
    expect(timeouts(m, m.deadline!)).toBe(0);
    expect(m.seats[0].left).toBe("timeout");
    expect(m.result).toBeNull();
    expect(stateOf(m).turn).toBe(1);
    resign(m, 1, T0 + CLOCK_MS.realtime + 50);
    expect(m.result).toMatchObject({ by: "resign", winners: [2], seat: 1 });
  });

  it("is played to its end by those who stay", () => {
    const m = started("realtime", 4);
    resign(m, 2, T0 + 10);
    for (let i = 0; i < 200 && !m.result; i++) {
      const seat = stateOf(m).turn;
      play(m, seat, i % 3 ? card(m, seat) : pass(seat), T0 + 100 + i);
    }
    expect(m.result).toMatchObject({ by: "game" });
  });
});

describe("the chat", () => {
  it("is for the whole table, in order, once the game is on", () => {
    expect(() => say(waiting(), 0, "hello", T0)).toThrow("opens");
    const m = started("realtime", 3);
    say(m, 0, "  good   luck  ", T0 + 10);
    say(m, 2, "you too", T0 + 20);
    expect(viewOf(m, 1).chat).toEqual([
      { id: 1, seat: 0, text: "good luck", at: T0 + 10 },
      { id: 2, seat: 2, text: "you too", at: T0 + 20 },
    ]);
    expect(summaryOf(m, 2).chat).toBe(1);
    expect(summaryOf(m, 1).chat).toBe(2);
    expect(chatNotice(m, m.chat![1])).toEqual({ title: "Noor", body: "you too" });
  });

  it("refuses an empty line, cuts a long one and slows a flood", () => {
    const m = started();
    expect(() => say(m, 0, "   ", T0)).toThrow("Write");
    expect(() => say(m, 0, 5, T0)).toThrow("Write");
    expect(say(m, 0, "x".repeat(CHAT_MAX + 50), T0).text).toHaveLength(CHAT_MAX);
    for (let i = 1; i < CHAT_BURST; i++) say(m, 0, `line ${i}`, T0 + i);
    expect(() => say(m, 0, "one more", T0 + 100)).toThrow("a lot");
    expect(() => say(m, 1, "me too", T0 + 100)).not.toThrow();
    expect(() => say(m, 0, "later", T0 + 60_000)).not.toThrow();
  });

  it("keeps the last lines only", () => {
    const m = started();
    for (let i = 0; i < CHAT_KEEP + 10; i++) say(m, i % 2, `line ${i}`, T0 + i * 20_000);
    expect(m.chat).toHaveLength(CHAT_KEEP);
    expect(m.chat!.at(-1)!.id).toBe(CHAT_KEEP + 10);
  });
});

describe("a rematch", () => {
  it("is asked for after the game, at the same table", () => {
    const m = started("async", 3);
    expect(() => rematchOptions(m, 1)).toThrow("over");
    resign(m, 0, T0 + 1);
    resign(m, 1, T0 + 2);
    expect(rematchOptions(m, 1)).toEqual({ clock: "async", players: 3, name: "Sanne" });
    m.rematch = { id: "next01", invite: "nextkey", by: 1 };
    expect(viewOf(m, 1).rematch).toEqual({ id: "next01", invite: "nextkey", mine: true });
    expect(viewOf(m, 2).rematch).toEqual({ id: "next01", invite: "nextkey", mine: false });
    expect(summaryOf(m, 2).rematch).toBe(true);
    expect(summaryOf(m, 1).rematch).toBe(false);
  });
});

describe("another device", () => {
  it("takes a seat over with its key, once, and the old device is out", () => {
    const m = started();
    addPush(m, 1, { endpoint: "https://push.test/old", keys: { p256dh: "p", auth: "a" } });
    openSeat(m, 1, "movekey", T0 + 10);
    expect(JSON.stringify(viewOf(m, 0))).not.toContain("movekey");
    expect(takeSeat(m, "movekey", "newdevice", T0 + 20)).toBe(1);
    expect(seatOf(m, "newdevice")).toBe(1);
    expect(() => seatOf(m, "guest1")).toThrow(MatchError);
    expect(viewOf(m, 1).push).toBe(false);
    expect(() => takeSeat(m, "movekey", "again", T0 + 30)).toThrow("used");
    expect(() => takeSeat(m, "", "again", T0 + 30)).toThrow("used");
  });
});

describe("notifications", () => {
  const sub = (n: number) => ({ endpoint: `https://push.test/${n}`, keys: { p256dh: "p", auth: "a" } });
  const at = (m: Match) => ({ status: statusOf(m), turn: m.startedAt ? stateOf(m).turn : null });

  it("keeps a few devices for a seat, each once", () => {
    const m = started();
    for (let i = 0; i < PUSH_MAX + 2; i++) addPush(m, 0, sub(i));
    addPush(m, 0, sub(PUSH_MAX + 1));
    expect(m.seats[0].push!.map((p) => p.endpoint)).toEqual(Array.from({ length: PUSH_MAX }, (_, i) => `https://push.test/${i + 2}`));
    expect(viewOf(m, 0).push).toBe(true);
    expect(viewOf(m, 1).push).toBe(false);
    dropPush(m, "https://push.test/3");
    expect(m.seats[0].push).toHaveLength(PUSH_MAX - 1);
    expect(() => addPush(m, 0, { endpoint: "http://plain.test", keys: { p256dh: "p", auth: "a" } })).toThrow("subscription");
    expect(() => addPush(m, 0, null)).toThrow("subscription");
  });

  it("tell who plays first that the game begins", () => {
    const m = waiting("async");
    const before = at(m);
    joinMatch(m, "key", "guest1", "Sanne", T0 + 5);
    expect(notice(m, 0, before)).toEqual({ title: "The game begins", body: "Every seat is taken. You play first, against Sanne." });
    expect(notice(m, 1, before)).toBeNull();
  });

  it("tell a player that it is their turn, once", () => {
    const m = started("async", 3);
    let before = at(m);
    play(m, 0, pass(0), T0 + 10);
    expect(notice(m, 1, before)).toEqual({ title: "Your turn", body: "Against Giel and Noor. You have 24 hours." });
    expect(notice(m, 2, before)).toBeNull();
    // A change that leaves the turn where it was says nothing again.
    before = at(m);
    setStanding(m, 2, true, T0 + 20);
    expect(notice(m, 1, before)).toBeNull();
  });

  it("tell how the game ended", () => {
    const m = started();
    const before = at(m);
    resign(m, 0, T0 + 10);
    expect(notice(m, 1, before)).toEqual({ title: "The game is over", body: "Giel resigned. You win." });
    const t = started();
    const was = at(t);
    timeouts(t, t.deadline!);
    expect(notice(t, 1, was)).toEqual({ title: "The game is over", body: "Giel ran out of time. You win." });
    expect(notice(t, 1, at(t))).toBeNull();
  });

  it("warn once when an hour is left on a clock of days", () => {
    const m = started("async");
    expect(nextAlarm(m)).toBe(m.deadline! - WARN_BEFORE);
    expect(dueWarning(m, m.deadline! - WARN_BEFORE - 1)).toBeNull();
    expect(dueWarning(m, m.deadline! - WARN_BEFORE)).toBe(0);
    expect(warningNotice(m, 0).body).toContain("Sanne");
    expect(dueWarning(m, m.deadline! - 5)).toBeNull();
    expect(nextAlarm(m)).toBe(m.deadline);
    // The next turn has a warning of its own.
    play(m, 0, pass(0), T0 + CLOCK_MS.async - 100);
    expect(nextAlarm(m)).toBe(m.deadline! - WARN_BEFORE);
    expect(dueWarning(m, m.deadline! - 10)).toBe(1);
  });

  it("do not warn in a game of one sitting", () => {
    const m = started("realtime");
    expect(nextAlarm(m)).toBe(m.deadline);
    expect(dueWarning(m, m.deadline! - 1)).toBeNull();
  });
});

describe("a test notification", () => {
  const keys = { p256dh: "p", auth: "a" };
  it("goes to a browser's own notification service", () => {
    for (const endpoint of ["https://web.push.apple.com/QA1", "https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x"]) expect(testable({ endpoint, keys })).toEqual({ endpoint, keys });
  });
  it("goes nowhere else", () => {
    for (const endpoint of ["https://example.com/push", "https://push.apple.com.evil.test/x", "https://evilpush.apple.com/x", "http://web.push.apple.com/x"]) expect(() => testable({ endpoint, keys })).toThrow(MatchError);
    expect(() => testable({ endpoint: "https://web.push.apple.com/x" })).toThrow(MatchError);
  });
});
