// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { Match, MatchError, createMatch, invitePreview, joinMatch, play, resign, seatOf, setStanding, stateOf, statusOf, summaryOf, timeouts, viewOf } from "../../server/src/match";
import { Game, pace } from "./Game";
import { LIST_KEY, OnlineEntry, inviteInAddress, retryAfter, timeLeft } from "./online";
import { DUNE } from "./themes/dune";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// ---------------------------------------------------------------- a server in the test
// The routes of server/src/worker.ts over the same match rules, without Cloudflare.

const SERVER = "https://server.test";
const matches = new Map<string, Match>();
let sockets: FakeSocket[] = [];
/** Which seat the next host gets: the real server draws it. */
let hostSeat = 0;
let down = false;

class FakeSocket {
  static OPEN = 1;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  id: string;
  token: string;
  constructor(url: string) {
    const u = new URL(url);
    this.id = u.pathname.split("/")[2];
    this.token = u.searchParams.get("token")!;
    sockets.push(this);
    queueMicrotask(() => {
      this.onopen?.();
      this.tell();
    });
  }
  tell() {
    const m = matches.get(this.id);
    if (m && this.readyState === 1) this.onmessage?.({ data: JSON.stringify({ type: "view", view: viewOf(m, seatOf(m, this.token)) }) });
  }
  send() {}
  close() {
    this.readyState = 3;
    sockets = sockets.filter((s) => s !== this);
  }
}
const broadcast = (id: string) => sockets.filter((s) => s.id === id).forEach((s) => s.tell());

const answer = (data: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(data), { status });
async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (down) throw new TypeError("Failed to fetch");
  const url = new URL(String(input));
  const parts = url.pathname.split("/").filter(Boolean);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  const token = new Headers(init?.headers).get("Authorization")?.replace("Bearer ", "") ?? null;
  const now = Date.now();
  try {
    if (parts.length === 1) {
      const id = `game${matches.size + 1}xx`;
      const m = createMatch({ id, clock: body.clock, hostSeat, hostToken: `host-${id}`, hostName: body.name, invites: ["key0", "key1"], seed: 11, now });
      matches.set(id, m);
      return answer({ id, token: `host-${id}`, seat: hostSeat, invite: m.seats.find((s) => s.invite)!.invite, view: viewOf(m, hostSeat) });
    }
    if (parts[1] === "status")
      return answer({
        games: (body.games as { id: string; token: string }[]).map(({ id, token }) => {
          const m = matches.get(id);
          return m ? summaryOf(m, seatOf(m, token)) : { id, error: "This game does not exist (any more).", status: 404 };
        }),
      });
    const m = matches.get(parts[1]);
    if (!m) throw new MatchError("This game does not exist (any more).", 404);
    if (parts[2] === "invite") return answer(invitePreview(m, parts[3]));
    if (parts[2] === "join") {
      const seat = joinMatch(m, body.invite, `guest-${m.id}`, body.name, now);
      broadcast(m.id);
      return answer({ token: `guest-${m.id}`, seat, view: viewOf(m, seat) });
    }
    const seat = seatOf(m, token);
    if (parts[2] === "move") play(m, seat, body.move, now);
    else if (parts[2] === "standing") setStanding(m, seat, body.on === true, now);
    else if (parts[2] === "resign") resign(m, seat, now);
    else if (parts[2] === "withdraw") {
      if (statusOf(m) !== "waiting") throw new MatchError("Your friend has just joined: the game is on.", 409);
      matches.delete(m.id);
      return answer(null, 204);
    }
    broadcast(m.id);
    return answer(viewOf(m, seat));
  } catch (e) {
    if (e instanceof MatchError) return answer({ error: e.message }, e.status);
    throw e;
  }
}

/** The friend on another device: straight to the match, as their app would through the server. */
const friend = (id: string, what: (m: Match, seat: number) => void) =>
  act(async () => {
    const m = matches.get(id)!;
    what(m, m.seats.findIndex((s) => s.token?.startsWith("guest") || s.invite));
    broadcast(id);
  });

// ---------------------------------------------------------------- the screen

let box: HTMLElement;
const $ = (q: string) => box.querySelector<HTMLElement>(q);
const all = (q: string) => [...box.querySelectorAll<HTMLElement>(q)];
const click = (el: Element | null | undefined) => act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const open = async () => {
  box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  await act(async () => root.render(<Game theme={DUNE} />));
  return () => act(() => root.unmount());
};
const type = (el: HTMLElement | null, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el!.dispatchEvent(new Event("input", { bubbles: true }));
  });
const games = () => JSON.parse(localStorage.getItem(LIST_KEY) ?? "[]") as OnlineEntry[];
const prompt = () => $("[data-prompt]")!.textContent;
/** Play the first card in hand, by tapping the first thing offered. */
async function playCard() {
  await click($("[data-hand] [data-card]:not([disabled])"));
  for (let taps = 0; taps < 12 && $("[data-confirm]")!.hasAttribute("disabled"); taps++) await click($(".edge-choice, .piece-choice"));
  await click($("[data-confirm]"));
}
/** The host invites a friend, who accepts: the table of the host. */
async function hostAndJoin(seat = 0) {
  hostSeat = seat;
  const close = await open();
  await click($("[data-online]"));
  type($("[data-name]"), "Giel");
  await click($("[data-clock=realtime]"));
  await click($("[data-invite]"));
  const id = games()[0].id;
  await friend(id, (m, s) => joinMatch(m, m.seats[s].invite!, `guest-${id}`, "Sanne", Date.now()));
  return { close, id };
}

describe("online on screen", () => {
  beforeEach(() => {
    localStorage.clear();
    matches.clear();
    sockets = [];
    hostSeat = 0;
    down = false;
    pace.settle = 0;
    history.replaceState(null, "", "/");
    vi.stubEnv("VITE_ONLINE_SERVER", SERVER);
    vi.stubGlobal("fetch", fakeFetch);
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    document.body.innerHTML = "";
  });

  it("is not offered when the site has no server", async () => {
    vi.stubEnv("VITE_ONLINE_SERVER", "");
    const close = await open();
    expect($("[data-online]")).toBeNull();
    close();
  });

  it("gives the host a link to send, and the table once the friend joins", async () => {
    const close = await open();
    await click($("[data-online]"));
    expect($("[data-lobby]")).not.toBeNull();
    type($("[data-name]"), "Giel");
    await click($("[data-invite]"));
    expect($("[data-waiting]")).not.toBeNull();
    const [entry] = games();
    const link = ($("[data-link]") as HTMLInputElement).value;
    expect(inviteInAddress(new URL(link).search)).toEqual({ id: entry.id, invite: entry.invite });
    expect(link).not.toContain(entry.token);
    expect(matches.get(entry.id)!.clock).toBe("async");

    await friend(entry.id, (m, s) => joinMatch(m, m.seats[s].invite!, `guest-${entry.id}`, "Sanne", Date.now()));
    expect($("[data-waiting]")).toBeNull();
    expect(all("[data-court]").map((c) => c.querySelector(".court-name")!.textContent)).toEqual(["Sanne", "Giel you"]);
    expect(prompt()).toBe("Your turn: play a card or pass.");
    close();
  });

  it("lets the host call off an invite nobody accepted", async () => {
    const close = await open();
    await click($("[data-online]"));
    await click($("[data-invite]"));
    await click($("[data-withdraw]"));
    expect($("[data-lobby]")).not.toBeNull();
    expect(games()).toEqual([]);
    expect(matches.size).toBe(0);
    close();
  });

  it("plays a turn through the server and waits for the friend", async () => {
    const { close, id } = await hostAndJoin();
    await playCard();
    expect(matches.get(id)!.moves).toHaveLength(1);
    expect(prompt()).toBe("Waiting for Sanne.");
    // The hand stays in view, and waits.
    expect(all("[data-hand] [data-card]").every((c) => c.hasAttribute("disabled"))).toBe(true);
    expect($("[data-pass]")).toBeNull();
    // The clock of whoever is on turn is in their court.
    expect($("[data-court='1'] .clock")!.textContent).toMatch(/^\d+:\d\d$/);
    expect(games()[0]).toMatchObject({ myTurn: false, status: "playing", names: ["Giel", "Sanne"] });

    await friend(id, (m, s) => play(m, s, { t: "pass", seat: s }, Date.now()));
    expect(prompt()).toBe("Your turn: play a card or pass.");
    expect($("[data-news]")!.textContent!.trim()).toBe("Sanne passes.");
    expect(games()[0].myTurn).toBe(true);
    close();
  });

  it("shows a region that the friend's pass decided", async () => {
    const { close, id } = await hostAndJoin();
    await click($("[data-pass]"));
    await friend(id, (m, s) => play(m, s, { t: "pass", seat: s }, Date.now()));
    expect($("[data-struggle-ok]")).not.toBeNull();
    await click($("[data-struggle-ok]"));
    expect(prompt()).toBe("Your turn: play a card or pass.");
    close();
  });

  it("keeps passing until the friend plays a card", async () => {
    const { close, id } = await hostAndJoin();
    await click($("[data-pass-on]"));
    const m = matches.get(id)!;
    expect(m.moves).toEqual([{ t: "pass", seat: 0 }]);
    expect(prompt()).toBe("You pass until Sanne plays a card.");
    expect($("[data-standing]")!.textContent).toBe("Stop passing");
    await click($("[data-standing]"));
    expect(m.seats[0].standing).toBe(false);
    expect($("[data-standing]")!.textContent).toBe("Keep passing");
    await click($("[data-standing]"));
    expect(m.seats[0].standing).toBe(true);
    // The friend passes: the host's pass follows by itself, and the region is decided.
    await friend(id, (mm, s) => play(mm, s, { t: "pass", seat: s }, Date.now()));
    expect(stateOf(m).struggle).toBe(1);
    expect($("[data-struggle-ok]")).not.toBeNull();
    close();
  });

  it("plays the second seat when the draw gives the host that one", async () => {
    const { close, id } = await hostAndJoin(1);
    expect(prompt()).toBe("Waiting for Sanne.");
    await friend(id, (m, s) => play(m, s, { t: "pass", seat: s }, Date.now()));
    expect(prompt()).toBe("Your turn: play a card or pass.");
    // Passing now would decide the region: the app asks first, as on one device.
    expect($("[data-pass-on]")).toBeNull();
    await click($("[data-pass]"));
    await click($("[data-pass-yes]"));
    expect(stateOf(matches.get(id)!).struggle).toBe(1);
    close();
  });

  it("ends when a player resigns, and says who", async () => {
    const { close, id } = await hostAndJoin();
    await click($("[data-menu]"));
    await click($("[data-resign]"));
    await click($("[data-resign-yes]"));
    expect(matches.get(id)!.result).toMatchObject({ by: "resign", winners: [1] });
    expect($("[data-end] h2")!.textContent).toBe("Sanne wins");
    expect($("[data-end] p")!.textContent).toBe("Giel resigned.");
    await click($("[data-new]"));
    expect($("[data-lobby]")).not.toBeNull();
    expect($("[data-game]")!.textContent).toContain("You lost");
    close();
  });

  it("ends when the friend runs out of time", async () => {
    const { close, id } = await hostAndJoin();
    await click($("[data-pass]"));
    await friend(id, (m) => timeouts(m, m.deadline!));
    expect($("[data-end] h2")!.textContent).toBe("Giel wins");
    expect($("[data-end] p")!.textContent).toBe("Sanne ran out of time.");
    close();
  });

  it("is played to the end of the game", async () => {
    const { close, id } = await hostAndJoin();
    const m = matches.get(id)!;
    for (let i = 0; i < 60 && !m.result; i++) {
      if ($("[data-struggle-ok]")) await click($("[data-struggle-ok]"));
      else if ($("[data-hand] [data-card]:not([disabled])")) await playCard();
      else await friend(id, (mm, s) => play(mm, s, { t: "pass", seat: s }, Date.now()));
    }
    expect(m.result).toMatchObject({ by: "game" });
    expect($("[data-end] h2")!.textContent).toMatch(/ wins?$/);
    close();
  });

  it("is still there after the app was closed, on top of the start", async () => {
    const { close, id } = await hostAndJoin();
    await click($("[data-pass]"));
    close();
    await friend(id, (m, s) => play(m, s, { t: "pass", seat: s }, Date.now()));
    const again = await open();
    // The list asks the server how the games stand.
    expect($("[data-game]")!.textContent).toContain("Against Sanne");
    expect($("[data-game]")!.textContent).toContain("Your turn");
    await click($("[data-game]"));
    expect(prompt()).toBe("Your turn: play a card or pass.");
    await click($("[data-menu]"));
    await click($("[data-leave]"));
    expect($("[data-lobby]")).not.toBeNull();
    again();
  });

  it("says so when a move does not reach the server, and keeps the turn", async () => {
    const { close, id } = await hostAndJoin();
    down = true;
    await click($("[data-pass]"));
    expect($("[data-trouble]")!.textContent).toContain("cannot be reached");
    expect(matches.get(id)!.moves).toHaveLength(0);
    down = false;
    await click($("[data-pass]"));
    expect($("[data-trouble]")).toBeNull();
    expect(matches.get(id)!.moves).toHaveLength(1);
    close();
  });

  it("lets a friend join from the link, under a name", async () => {
    const m = createMatch({ id: "theirs01", clock: "async", hostSeat: 0, hostToken: "host-theirs01", hostName: "Giel", invites: ["key0", "key1"], seed: 5, now: Date.now() });
    matches.set(m.id, m);
    history.replaceState(null, "", "/?join=theirs01.key1");
    const close = await open();
    expect($("[data-join]")!.textContent).toContain("Giel invites you to a game for two.");
    expect($("[data-join]")!.textContent).toContain("24 hours");
    // The invite is taken out of the address: it works once.
    expect(location.search).toBe("");
    type($("[data-name]"), "Sanne");
    await click($("[data-join-yes]"));
    expect(m.seats[1].name).toBe("Sanne");
    expect(prompt()).toBe("Waiting for Giel.");
    expect(games()[0]).toMatchObject({ id: "theirs01", seat: 1 });
    close();
  });

  it("tells a friend when the invite no longer works", async () => {
    history.replaceState(null, "", "/?join=nothere1.key1");
    const close = await open();
    expect($("[role=alert]")!.textContent).toContain("does not exist");
    expect($("[data-join-yes]")).toBeNull();
    close();
  });

  it("opens the game itself when the host taps their own link", async () => {
    const { close, id } = await hostAndJoin();
    close();
    history.replaceState(null, "", `/?join=${id}.key1`);
    const again = await open();
    expect($("[data-join]")).toBeNull();
    expect(prompt()).toBe("Your turn: play a card or pass.");
    again();
  });
});

describe("the words and numbers of online", () => {
  it("reads an invite from an address, and nothing else", () => {
    expect(inviteInAddress("?join=abcdef123.KEY_key-1")).toEqual({ id: "abcdef123", invite: "KEY_key-1" });
    expect(inviteInAddress("?join=abc.key")).toBeNull();
    expect(inviteInAddress("?join=abcdef123")).toBeNull();
    expect(inviteInAddress("?join=abcdef123.key.more")).toBeNull();
    expect(inviteInAddress("?join=abcdef123.k%2Fy")).toBeNull();
    expect(inviteInAddress("")).toBeNull();
  });

  it("says how much time is left", () => {
    expect(timeLeft(10 * 60_000)).toBe("10:00");
    expect(timeLeft(59_001)).toBe("1:00");
    expect(timeLeft(5_000)).toBe("0:05");
    expect(timeLeft(-5)).toBe("0:00");
    expect(timeLeft(90 * 60_000)).toBe("1 h 30 min");
    expect(timeLeft(24 * 3600_000)).toBe("24 h");
  });

  it("waits longer each time before it connects again, up to half a minute", () => {
    expect([0, 1, 2, 5, 9].map(retryAfter)).toEqual([1000, 2000, 4000, 30_000, 30_000]);
  });
});
