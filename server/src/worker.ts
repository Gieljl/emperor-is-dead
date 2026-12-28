// The online server: a Cloudflare Worker with one Durable Object per game.
// The object keeps the game as its start and its moves, checks every move
// with the same rules engine as the app, runs the clock with an alarm and
// tells every player at the table of each change.
//
// Routes (JSON; the player's key goes in "Authorization: Bearer <token>"):
//   POST /games                    { clock, name } → { id, token, seat, invite, view }
//   POST /games/status             { games: [{ id, token }] } → { games: [summary | { id, error, status }] }
//   GET  /games/:id/invite/:key    what the invite is for, before accepting it
//   POST /games/:id/join           { invite, name } → { token, seat, view }
//   GET  /games/:id                → view
//   GET  /games/:id/summary        → summary
//   POST /games/:id/move           { move } → view
//   POST /games/:id/standing       { on } → view: pass until someone plays a card, or stop doing so
//   POST /games/:id/resign         → view
//   POST /games/:id/withdraw       → 204: the host calls off a game nobody has joined
//   GET  /games/:id/ws?token=…     WebSocket: { type: "view", view } on every change;
//                                  { type: "ping" } is answered with { type: "pong" }

import { DurableObject } from "cloudflare:workers";
import type { Move } from "../../src/game/engine/engine";
import { Clock, Match, MatchError, SEATS, createMatch, expired, invitePreview, joinMatch, nextAlarm, play, resign, seatOf, setStanding, statusOf, summaryOf, timeouts, upgradeMatch, viewOf } from "./match";

export interface Env {
  GAMES: DurableObjectNamespace<GameRoom>;
  /** Comma-separated origins allowed to call the API, or "*". */
  ALLOWED_ORIGINS: string;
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

/** Ask each game a player is in for its summary, at most 50 at once. */
async function statuses(req: Request, env: Env) {
  const { games } = await body<{ games?: Array<{ id?: unknown; token?: unknown }> }>(req);
  if (!Array.isArray(games) || games.length > 50) throw new MatchError("Expected a list of at most 50 games.");
  return Promise.all(
    games.map(async ({ id, token }) => {
      if (typeof id !== "string" || typeof token !== "string" || !ID.test(id)) return { id, error: "Not found.", status: 404 };
      const res = await env.GAMES.get(env.GAMES.idFromName(id)).fetch(new Request("https://room/summary", { headers: { Authorization: `Bearer ${token}` } }));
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
      if (parts[0] !== "games") return cors(req, env, json({ error: "Not found." }, 404));
      if (parts.length === 2 && parts[1] === "status" && req.method === "POST") return cors(req, env, json({ games: await statuses(req, env) }));
      // A new game gets a fresh id; everything else goes to the game's own object.
      const id = parts.length === 1 && req.method === "POST" ? randomId(9) : parts[1];
      if (!id || !ID.test(id)) return cors(req, env, json({ error: "Not found." }, 404));
      const inner = new URL(req.url);
      inner.pathname = parts.length === 1 ? `/create/${id}` : "/" + parts.slice(2).join("/");
      return cors(req, env, await env.GAMES.get(env.GAMES.idFromName(id)).fetch(new Request(inner, req)));
    } catch (e) {
      return cors(req, env, fail(e));
    }
  },
} satisfies ExportedHandler<Env>;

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

  /** Keep the change and tell everyone at the table. */
  private async changed(m: Match) {
    this.match = m;
    await this.ctx.storage.put("match", m);
    await this.ctx.storage.setAlarm(nextAlarm(m));
    for (const ws of this.ctx.getWebSockets()) {
      const seat = ws.deserializeAttachment() as number | null;
      if (seat === null) continue;
      try {
        ws.send(JSON.stringify({ type: "view", view: viewOf(m, seat) }));
      } catch {
        /* closed meanwhile */
      }
    }
  }

  private async remove() {
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "gone");
    this.match = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const now = Date.now();
    try {
      if (parts[0] === "create" && req.method === "POST") {
        if (await this.ctx.storage.get("match")) throw new MatchError("Please try again.", 409);
        const o = await body<{ clock: Clock; name?: unknown }>(req);
        const token = randomId(24);
        // Seat 0 plays first: who that is, is drawn.
        const seat = Math.random() < 0.5 ? 0 : 1;
        const m = createMatch({
          id: parts[1],
          clock: o.clock,
          hostSeat: seat,
          hostToken: token,
          hostName: o.name,
          invites: Array.from({ length: SEATS }, () => randomId(12)),
          seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1,
          now,
        });
        await this.changed(m);
        return json({ id: m.id, token, seat, invite: m.seats.find((s) => s.invite)!.invite, view: viewOf(m, seat) });
      }

      const m = await this.load();
      // A clock may have run out since the last alarm (alarms can be a little late).
      if (timeouts(m, now)) await this.changed(m);

      if (parts[0] === "invite" && req.method === "GET") return json(invitePreview(m, parts[1] ?? ""));

      if (parts[0] === "join" && req.method === "POST") {
        const { invite, name } = await body<{ invite: string; name?: unknown }>(req);
        const token = randomId(24);
        const seat = joinMatch(m, invite, token, name, now);
        await this.changed(m);
        return json({ token, seat, view: viewOf(m, seat) });
      }

      if (parts[0] === "ws") {
        if (req.headers.get("Upgrade") !== "websocket") throw new MatchError("Expected a WebSocket.", 426);
        const seat = seatOf(m, url.searchParams.get("token"));
        const pair = new WebSocketPair();
        this.ctx.acceptWebSocket(pair[1]);
        pair[1].serializeAttachment(seat);
        pair[1].send(JSON.stringify({ type: "view", view: viewOf(m, seat) }));
        return new Response(null, { status: 101, webSocket: pair[0] });
      }

      const seat = seatOf(m, bearer(req));
      if (parts.length === 0 && req.method === "GET") return json(viewOf(m, seat));
      if (parts[0] === "summary" && req.method === "GET") return json(summaryOf(m, seat));
      if (parts[0] === "move" && req.method === "POST") {
        const { move } = await body<{ move: Move }>(req);
        play(m, seat, move, now);
        await this.changed(m);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "standing" && req.method === "POST") {
        const { on } = await body<{ on?: unknown }>(req);
        setStanding(m, seat, on === true, now);
        await this.changed(m);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "resign" && req.method === "POST") {
        resign(m, seat, now);
        await this.changed(m);
        return json(viewOf(m, seat));
      }
      if (parts[0] === "withdraw" && req.method === "POST") {
        if (statusOf(m) !== "waiting") throw new MatchError("Your friend has just joined: the game is on.", 409);
        await this.remove();
        return new Response(null, { status: 204 });
      }
      throw new MatchError("Not found.", 404);
    } catch (e) {
      return fail(e);
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message !== "string") return;
    try {
      if ((JSON.parse(message) as { type?: string }).type === "ping") ws.send(JSON.stringify({ type: "pong" }));
    } catch {
      /* not ours */
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      /* already closed */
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
    if (expired(m, now)) return this.remove();
    if (timeouts(m, now)) return this.changed(m);
    await this.ctx.storage.setAlarm(nextAlarm(m));
  }
}
