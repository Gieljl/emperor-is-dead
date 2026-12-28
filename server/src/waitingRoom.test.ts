import { INVITE_TTL, createMatch, joinMatch } from "./match";
import { BOARD_MAX, ONLINE_FOR, OPEN_PER_SENDER, Posting, board, postingOf, roomFor, takeable } from "./waitingRoom";

const T0 = 5_000_000;
const open = (id: string, clock: "realtime" | "async", now = T0, players = 2) =>
  createMatch({ id, clock, players, hostSeat: 0, hostToken: `host-${id}`, hostName: "Giel", invite: `key-${id}`, open: true, seed: 3, now });

describe("the waiting room", () => {
  it("shows a game with who is in and how many seats are taken, and nothing of the server's own", () => {
    const m = open("gameaaa1", "async", T0, 3);
    joinMatch(m, "key-gameaaa1", "guest", null, T0 + 1);
    const [shown] = board([postingOf(m, "sender-hash", T0 + 2)], T0 + 3);
    expect(shown).toEqual({ id: "gameaaa1", invite: "key-gameaaa1", names: ["Giel"], clock: "async", players: 3, taken: 2, createdAt: T0 });
    expect(JSON.stringify(shown)).not.toContain("host-");
  });

  it("shows a game in one sitting only while someone is there", () => {
    const p = postingOf(open("gameaaa1", "realtime"), "s", T0);
    expect(takeable(p, T0 + ONLINE_FOR - 1)).toBe(true);
    expect(takeable(p, T0 + ONLINE_FOR)).toBe(false);
    expect(takeable({ ...p, seen: 0 }, T0)).toBe(false);
    // Over days nobody needs to be there.
    expect(takeable({ ...postingOf(open("gameaaa2", "async"), "s", T0), seen: 0 }, T0 + 3 * 24 * 3600_000)).toBe(true);
  });

  it("drops a game after a week, and shows the newest first", () => {
    const old = postingOf(open("gameold1", "async", T0), "a", T0);
    const fresh = postingOf(open("gamenew1", "async", T0 + 1000), "b", T0 + 1000);
    expect(board([old, fresh], T0 + 2000).map((g) => g.id)).toEqual(["gamenew1", "gameold1"]);
    expect(board([old, fresh], T0 + INVITE_TTL).map((g) => g.id)).toEqual(["gamenew1"]);
  });

  it("gives one player a few places, and the board an end", () => {
    const mine: Posting[] = Array.from({ length: OPEN_PER_SENDER }, (_, i) => postingOf(open(`gamemine${i}`, "async"), "me", T0));
    expect(roomFor(mine.slice(1), "me", T0)).toBe(true);
    expect(roomFor(mine, "me", T0)).toBe(false);
    expect(roomFor(mine, "you", T0)).toBe(true);
    const many = Array.from({ length: BOARD_MAX + 5 }, (_, i) => postingOf(open(`gamemany${i}`, "async", T0 + i), `s${i}`, T0 + i));
    expect(board(many, T0 + 1000)).toHaveLength(BOARD_MAX);
  });
});
