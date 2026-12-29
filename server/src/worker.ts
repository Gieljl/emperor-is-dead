// The online server: a Cloudflare Worker with one Durable Object per game.
// The object keeps the game as its start and its moves, checks every move
// with the same rules engine as the app, runs the clock with an alarm, tells
// every player at the table of each change, and sends a notification to a
// player whose app is closed.
//
// Routes (JSON; the player's key goes in "Authorization: Bearer <token>"):
//   GET  /vapid                    { publicKey } for notifications (null: not set up)
//   GET  /waiting                  { games: [open game] }: the board of the waiting room
//   POST /games                    { clock, players, name, open } → { id, token, seat, view }
//                                  open: true puts it in the waiting room, for anyone
//   POST /games/status             { games: [{ id, token }] } → { games: [summary | { id, error, status }] }
//   GET  /games/:id/invite/:key    what the invite is for, before accepting it
//   POST /games/:id/join           { invite, name } → { token, seat, view }
//   POST /games/:id/take           { key } → { token, seat, view }: take a seat over on another device
//   GET  /games/:id                → view
//   GET  /games/:id/summary        → summary
//   POST /games/:id/move           { move } → view
//   POST /games/:id/standing       { on } → view: pass until someone plays a card, or stop doing so
//   POST /games/:id/resign         → view
//   POST /games/:id/chat           { text } → view
//   POST /games/:id/rematch        after the game: → { id, token, seat, view } of a new game,
//                                  or { join: { id, invite } } when someone else asked first
//   POST /games/:id/handover       → { key }: a key that moves this seat to another device, once
//   POST /games/:id/push           { subscription } → view: notifications for this seat on that device
//   POST /games/:id/unpush         { endpoint } → view
//   POST /games/:id/withdraw       → 204: calls off a game nobody else has joined
//   GET  /games/:id/ws?token=…     WebSocket: { type: "view", view } on every change;
//                                  send { type: "visible", visible } when the app is shown or hidden;
//                                  { type: "ping" } is answered with { type: "pong" }

import { DurableObject } from "cloudflare:workers";
import type { Move, Seat } from "../../src/game/engine/engine";
import {
  testable,
  Clock,
  Match,
  MatchError,
  Notice,
  Status,
  addPush,
  chatNotice,
  createMatch,
  dropPush,
  dueWarning,
  expired,
  invitePreview,
  joinMatch,
  nextAlarm,
  notice,
  openSeat,
  play,
  rematchNotice,
  rematchOptions,
  resign,
  say,
  seatOf,
  setStanding,
  stateOf,
  statusOf,
  summaryOf,
  takeSeat,
  timeouts,
  upgradeMatch,
  viewOf,
  warningNotice,
} from "./match";
import { ONLINE_FOR, OpenGame, Posting, board, outdated, postingOf, roomFor } from "./waitingRoom";
import { PushMessage, Vapid, pushStatus, sendPush } from "./webpush";

export interface Env {
  GAMES: DurableObjectNamespace<GameRoom>;
  WAITING: DurableObjectNamespace<WaitingRoom>;
  /** Comma-separated origins allowed to call the API, or "*". */
  ALLOWED_ORIGINS: string;
  /** Where the game is played, for the link in a notification. */
  PLAY_URL: string;
  /** Keys for notifications (secrets), and a contact for the services that deliver them. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

const ID = /^[A-Za-z0-9_-]{6,32}$/;

const randomId = (bytes: number) => {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

/** The answer to a request that went wrong. An error of ours, not of the request, goes into the log. */
const fail = (e: unknown) => {
  if (e instanceof MatchError) return json({ error: e.message }, e.status);
  console.error(e);
  return json({ error: "Something went wrong on the server." }, 500);
};

const bearer = (req: Request) => req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? null;

async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new MatchError("Expected a JSON body.");
  }
}

function cors(req: Request, env: Env, res: Response): Response {
  if (res.status === 101) return res;
  const origin = req.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim());
  const out = new Response(res.body, res);
  if (allowed.includes("*")) out.headers.set("Access-Control-Allow-Origin", "*");
  else if (origin && allowed.includes(origin)) {
    out.headers.set("Access-Control-Allow-Origin", origin);
    out.headers.set("Vary", "Origin");
  }
  out.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  out.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  out.headers.set("Access-Control-Max-Age", "86400");
  return out;
}

/** A short hash of the sender's address: tells hosts apart for the limit on the waiting room, without keeping the address. */
async function senderKey(req: Request): Promise<string> {
  const ip = req.headers.get("CF-Connecting-IP") ?? "unknown";
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`waiting:${ip}`)));
  return Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Carries that hash from the worker to a game's object. The worker always sets or removes it, so an app cannot send one of its own. */
const SENDER_HEADER = "X-Sender";

/** The one object that keeps the board of the waiting room. */
const waitingOf = (env: Env) => env.WAITING.get(env.WAITING.idFromName("all"));
const roomOf = (env: Env, id: string) => env.GAMES.get(env.GAMES.idFromName(id));

/** Ask each game a player is in for its summary, at most 50 at once. */
async function statuses(req: Request, env: Env) {
  const { games } = await body<{ games?: Array<{ id?: unknown; token?: unknown }> }>(req);
  if (!Array.isArray(games) || games.length > 50) throw new MatchError("Expected a list of at most 50 games.");
  return Promise.all(
    games.map(async ({ id, token }) => {
      if (typeof id !== "string" || typeof token !== "string" || !ID.test(id)) return { id, error: "Not found.", status: 404 };
      const res = await roomOf(env, id).fetch(new Request("https://room/summary", { headers: { Authorization: `Bearer ${token}` } }));
      const data = (await res.json()) as Record<string, unknown>;
      return res.ok ? data : { id, error: data.error ?? "Not found.", status: res.status };
    }),
  );
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") return cors(req, env, new Response(null, { status: 204 }));
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    try {
      if (parts.length === 1 && parts[0] === "vapid" && req.method === "GET") return cors(req, env, json({ publicKey: env.VAPID_PUBLIC_KEY || null }));
      // A test notification to the device that asks for it: the answer of its notification service tells what is wrong, if anything.
      if (parts.length === 1 && parts[0] === "push-test" && req.method === "POST") {
        if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return cors(req, env, json({ status: 0 }));
        const { subscription } = await body<{ subscription: unknown }>(req);
        const vapid = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT || env.PLAY_URL || "https://example.com/" };
        const status = await pushStatus(vapid, testable(subscription), { title: "Notifications work", body: "This device tells you when it is your turn.", url: env.PLAY_URL || "/", tag: "test" }, 60);
        return cors(req, env, json({ status }));
      }
      if (parts.length === 1 && parts[0] === "waiting" && req.method === "GET") return cors(req, env, json({ games: await waitingOf(env).list() }));
      if (parts[0] !== "games") return cors(req, env, json({ error: "Not found." }, 404));
      if (parts.length === 2 && parts[1] === "status" && req.method === "POST") return cors(req, env, json({ games: await statuses(req, env) }));
      // A new game gets a fresh id; everything else goes to the game's own object.
      const id = parts.length === 1 && req.method === "POST" ? randomId(9) : parts[1];
      if (!id || !ID.test(id)) return cors(req, env, json({ error: "Not found." }, 404));
      const inner = new URL(req.url);
      inner.pathname = parts.length === 1 ? `/create/${id}` : "/" + parts.slice(2).join("/");
      const forward = new Request(inner, req);
      if (parts.length === 1) forward.headers.set(SENDER_HEADER, await senderKey(req));
      else forward.headers.delete(SENDER_HEADER);
      return cors(req, env, await roomOf(env, id).fetch(forward));
    } catch (e) {
      return cors(req, env, fail(e));
    }
  },
} satisfies ExportedHandler<Env>;

// ------------------------------------------------------------------ a game

/** What a connection is for: its seat, whether the app is on screen, and when it last said so. */
interface SocketInfo {
  seat: Seat;
  visible: boolean;
  at: number;
}

const infoOf = (ws: WebSocket) => ws.deserializeAttachment() as SocketInfo | null;

interface CreateBody {
  clock: Clock;
  players?: number;
  name?: unknown;
  open?: boolean;
}

export class GameRoom extends DurableObject<Env> {
  private match: Match | null | undefined;

  private async load(): Promise<Match> {
    if (this.match === undefined) {
      const stored = (await this.ctx.storage.get<Match>("match")) ?? null;
      this.match = stored && upgradeMatch(stored);
    }
    if (!this.match) throw new MatchError("This game does not exist (any more).", 404);
    return this.match;
  }

  private get vapid(): Vapid | null {
    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = this.env;
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return null;
    return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY, subject: VAPID_SUBJECT || this.env.PLAY_URL || "https://example.com/" };
  }

  /** Keep the change and tell everyone at the table. */
  private async save(m: Match) {
    this.match = m;
    await this.ctx.storage.put("match", m);
    await this.ctx.storage.setAlarm(nextAlarm(m));
    for (const ws of this.ctx.getWebSockets()) {
      const info = infoOf(ws);
      if (!info) continue;
      try {
        ws.send(JSON.stringify({ type: "view", view: viewOf(m, info.seat) }));
      } catch {
        /* closed meanwhile */
      }
    }
  }

  /** Has this seat the game on screen right now? */
  private watching(seat: Seat): boolean {
    const now = Date.now();
    return this.ctx.getWebSockets().some((ws) => {
      const info = infoOf(ws);
      return !!info && info.seat === seat && info.visible && ws.readyState === WebSocket.OPEN && now - info.at < ONLINE_FOR;
    });
  }

  /** Tell a player what happened, by notification, unless they are watching already. */
  private async notify(m: Match, seat: Seat, text: Notice, chat = false) {
    const vapid = this.vapid;
    const subs = m.seats[seat].push ?? [];
    if (!vapid || !subs.length || this.watching(seat)) return;
    const base = this.env.PLAY_URL || "/";
    const msg: PushMessage = { ...text, url: `${base}${base.includes("?") ? "&" : "?"}game=${m.id}`, tag: chat ? `chat-${m.id}` : `game-${m.id}`, game: m.id };
    let gone = false;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          if ((await sendPush(vapid, sub, msg)) === "gone") {
            dropPush(m, sub.endpoint);
            gone = true;
          }
        } catch (e) {
          console.error("push failed", e);
        }
      }),
    );
    if (gone) await this.ctx.storage.put("match", m);
  }

  /** Save, and notify everyone but `actor` for whom the change means something (see notice). */
  private async changed(m: Match, before: { status: Status; turn: Seat | null }, actor: Seat | null) {
    await this.save(m);
    this.ctx.waitUntil(
      Promise.all(
        m.seats.map((_, seat) => {
          const text = seat === actor ? null : notice(m, seat, before);
          return text ? this.notify(m, seat, text) : undefined;
        }),
      ),
    );
  }

  /** Keep the board of the waiting room right, without holding anything up. */
  private onBoard(m: Match, what: "put" | "off" | "here" | "away", sender = "") {
    const waiting = waitingOf(this.env);
    const done = what === "off" ? waiting.remove(m.id) : what === "put" ? waiting.put(postingOf(m, sender, Date.now())) : m.open && !m.startedAt ? waiting.touch(m.id, what === "here") : null;
    if (done) this.ctx.waitUntil(done.catch((e) => console.error("waiting room failed", e)));
  }

  private async remove(m: Match | null) {
    if (m?.open) this.onBoard(m, "off");
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "gone");
    this.match = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  private async create(id: string, o: CreateBody, sender: string, now: number) {
    if (await this.ctx.storage.get("match")) throw new MatchError("Please try again.", 409);
    const players = o.players ?? 2;
    const token = randomId(24);
    // Seat 0 plays first: who that is, is drawn.
    const seat = crypto.getRandomValues(new Uint32Array(1))[0] % (Number.isInteger(players) && players > 0 ? players : 2);
    const m = createMatch({ id, clock: o.clock, players, hostSeat: seat, hostToken: token, hostName: o.name, invite: randomId(12), open: o.open === true, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, now });
    if (m.open && !(await waitingOf(this.env).add(postingOf(m, sender, now)))) {
      throw new MatchError("You have a lot of games in the waiting room already: wait for players, or call one off.", 429);
    }
    await this.save(m);
    return { id: m.id, token, seat, view: viewOf(m, seat) };
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const now = Date.now();
    try {
      if (parts[0] === "create" && req.method === "POST") return json(await this.create(parts[1], await body<CreateBody>(req), req.headers.get(SENDER_HEADER) ?? "", now));

      const m = await this.load();
      const before = { status: statusOf(m), turn: m.startedAt ? stateOf(m).turn : null };

      // A clock may have run out since the last alarm (alarms can be a little late).
      if (timeouts(m, now) !== null) await this.changed(m, before, null);

      if (parts[0] === "invite" && req.method === "GET") return json(invitePreview(m, parts[1] ?? ""));

      if (parts[0] === "join" && req.method === "POST") {
        const { invite, name } = await body<{ invite: string; name?: unknown }>(req);
        const token = randomId(24);
        const listed = !!m.open;
        const seat = joinMatch(m, invite, token, name, now);
        if (listed) this.onBoard(m, m.open ? "put" : "off");
        await this.changed(m, before, seat);
        return json({ token, seat, view: viewOf(m, seat) });
      }

      if (parts[0] === "take" && req.method === "POST") {
        const { key } = await body<{ key: string }>(req);
        const token = randomId(24);
        const seat = takeSeat(m, typeof key === "string" ? key : "", token, now);
        // The device that had the seat lets go of it.
        for (const ws of this.ctx.getWebSockets()) if (infoOf(ws)?.seat === seat) ws.close(4001, "This seat is now played on another device.");
        await this.save(m);
        return json({ token, seat, view: viewOf(m, seat) });
      }

      if (parts[0] === "ws") {
        if (req.headers.get("Upgrade") !== "websocket") throw new MatchError("Expected a WebSocket.", 426);
        const seat = seatOf(m, url.searchParams.get("token"));
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment({ seat, visible: true, at: now } satisfies SocketInfo);
        pair[1].send(JSON.stringify({ type: "view", view: viewOf(m, seat) }));
        this.onBoard(m, "here");
        return new Response(null, { status: 101, webSocket: pair[0] });
      }

      const seat = seatOf(m, bearer(req));
      if (parts.length === 0 && req.method === "GET") return json(viewOf(m, seat));
      if (parts[0] === "summary" && req.method === "GET") return json(summaryOf(m, seat));
      if (parts[0] === "move" && req.method === "POST") {
        const { move } = await body<{ move: Move }>(req);
        play(m, seat, move, now);
        await this.changed(m, before, seat);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "standing" && req.method === "POST") {
        const { on } = await body<{ on?: unknown }>(req);
        setStanding(m, seat, on === true, now);
        await this.changed(m, before, seat);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "resign" && req.method === "POST") {
        resign(m, seat, now);
        await this.changed(m, before, seat);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "chat" && req.method === "POST") {
        const { text } = await body<{ text?: unknown }>(req);
        const line = say(m, seat, text, now);
        await this.save(m);
        this.ctx.waitUntil(Promise.all(m.seats.map((_, i) => (i === seat ? undefined : this.notify(m, i, chatNotice(m, line), true)))));
        return json(viewOf(m, seat));
      }
      if (parts[0] === "rematch" && req.method === "POST") {
        // Someone else asked first: into the game they made.
        if (m.rematch && m.rematch.by !== seat) return json({ join: { id: m.rematch.id, invite: m.rematch.invite } });
        if (m.rematch) throw new MatchError("You have asked for a rematch already.", 409);
        const id = randomId(9);
        const made = await roomOf(this.env, id).make(id, rematchOptions(m, seat));
        // While that game was being made, someone else can have asked too: theirs is kept.
        const asked = m.rematch as Match["rematch"];
        if (asked) return json({ join: { id: asked.id, invite: asked.invite } });
        m.rematch = { id, invite: made.view.invite!, by: seat };
        m.version++;
        await this.save(m);
        this.ctx.waitUntil(Promise.all(m.seats.map((_, i) => (i === seat ? undefined : this.notify(m, i, rematchNotice(m, seat))))));
        return json(made);
      }
      if (parts[0] === "handover" && req.method === "POST") {
        const key = randomId(18);
        openSeat(m, seat, key, now);
        await this.save(m);
        return json({ key });
      }
      if (parts[0] === "push" && req.method === "POST") {
        const { subscription } = await body<{ subscription: unknown }>(req);
        addPush(m, seat, subscription);
        await this.save(m);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "unpush" && req.method === "POST") {
        const { endpoint } = await body<{ endpoint: unknown }>(req);
        m.seats[seat].push = (m.seats[seat].push ?? []).filter((p) => p.endpoint !== endpoint);
        await this.save(m);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "withdraw" && req.method === "POST") {
        if (statusOf(m) !== "waiting") throw new MatchError("Every seat has just been taken: the game is on.", 409);
        if (m.seats.filter((s) => s.token).length > 1) throw new MatchError("Someone has joined already: the game waits for the rest.", 409);
        await this.remove(m);
        return new Response(null, { status: 204 });
      }
      throw new MatchError("Not found.", 404);
    } catch (e) {
      return fail(e);
    }
  }

  /** A new game made by another game's object, for a rematch. */
  async make(id: string, o: CreateBody) {
    return this.create(id, o, "", Date.now());
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const info = infoOf(ws);
    if (!info || typeof message !== "string") return;
    try {
      const msg = JSON.parse(message) as { type?: string; visible?: boolean };
      if (msg.type === "visible") ws.serializeAttachment({ ...info, visible: !!msg.visible, at: Date.now() } satisfies SocketInfo);
      else if (msg.type === "ping") {
        ws.serializeAttachment({ ...info, at: Date.now() } satisfies SocketInfo);
        ws.send(JSON.stringify({ type: "pong" }));
      } else return;
      const m = await this.load();
      const anyone = this.ctx.getWebSockets().some((s) => infoOf(s)?.visible);
      this.onBoard(m, anyone ? "here" : "away");
    } catch {
      /* not ours, or the game is gone */
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      /* already closed */
    }
    try {
      const m = await this.load();
      if (!this.ctx.getWebSockets().some((s) => s !== ws && infoOf(s)?.visible)) this.onBoard(m, "away");
    } catch {
      /* the game is gone */
    }
  }

  async alarm() {
    let m: Match;
    try {
      m = await this.load();
    } catch {
      return;
    }
    const now = Date.now();
    if (expired(m, now)) return this.remove(m);
    const before = { status: statusOf(m), turn: m.startedAt ? stateOf(m).turn : null };
    if (timeouts(m, now) !== null) return this.changed(m, before, null);
    // An hour left on a clock of days: one more notification.
    const warn = dueWarning(m, now);
    await this.ctx.storage.put("match", m);
    await this.ctx.storage.setAlarm(nextAlarm(m));
    if (warn !== null) await this.notify(m, warn, warningNotice(m, warn));
  }
}

// ------------------------------------------------------------------ the waiting room

/** Keeps the board of the waiting room (see waitingRoom.ts): the games put themselves on it and take themselves off. */
export class WaitingRoom extends DurableObject<Env> {
  private async all(): Promise<Posting[]> {
    return [...(await this.ctx.storage.list<Posting>({ prefix: "open:" })).values()];
  }

  /** False when this player holds too many places already. */
  async add(p: Posting): Promise<boolean> {
    const now = Date.now();
    const all = await this.all();
    for (const old of all) if (outdated(old, now)) await this.remove(old.id);
    if (!roomFor(all, p.sender, now)) return false;
    await this.ctx.storage.put(`open:${p.id}`, p);
    return true;
  }

  /** Someone joined: the game shows who is in now. */
  async put(p: Posting): Promise<void> {
    const old = await this.ctx.storage.get<Posting>(`open:${p.id}`);
    if (old) await this.ctx.storage.put(`open:${p.id}`, { ...p, sender: old.sender });
  }

  /** Someone at the table is there, or all have left the screen. */
  async touch(id: string, here: boolean): Promise<void> {
    const p = await this.ctx.storage.get<Posting>(`open:${id}`);
    if (p) await this.ctx.storage.put(`open:${id}`, { ...p, seen: here ? Date.now() : 0 });
  }

  async remove(id: string): Promise<void> {
    await this.ctx.storage.delete(`open:${id}`);
  }

  async list(): Promise<OpenGame[]> {
    return board(await this.all(), Date.now());
  }
}
