import * as React from "react";
import type { Move } from "./engine/engine";
import { Modal } from "./Modal";
import { Sign } from "./pieces";
import {
  CLOCKS,
  Clock,
  InvitePreview,
  MatchView,
  OnlineEntry,
  OpenGame,
  PushState,
  createGame,
  disablePush,
  enablePush,
  forgetGame,
  handoverLink,
  inviteLink,
  joinGame,
  lastChat,
  listGames,
  markChatSeen,
  nameOf,
  noteView,
  openGames,
  playerName,
  previewInvite,
  pushState,
  refreshGames,
  rematch,
  sendChat,
  sendMove,
  sendResign,
  sendStanding,
  storePlayerName,
  timeLeft,
  unread,
  watchGame,
  withdrawGame,
} from "./online";
import { Theme } from "./themes/theme";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const WORDS = ["", "", "two", "three", "four"];
/** "Anna, Ben and Cas". */
export const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The time left until a moment, counting down on screen. */
export function TimeLeft({ until }: { until: number }) {
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="clock">{timeLeft(until - now)}</span>;
}

const others = (entry: OnlineEntry) => (entry.names ?? []).map((_, i) => i).filter((i) => i !== entry.seat);
const foes = (entry: OnlineEntry) => listed(others(entry).map((i) => nameOf(entry.names, i)));

/** How a game stands, in a few words, for the list. */
function standing(entry: OnlineEntry): React.ReactNode {
  if (entry.gone) return "No longer kept";
  if (entry.status === "waiting") return "Waiting for players";
  if (entry.status === "over") return entry.rematch ? "Asked for a rematch" : entry.won ? "You won" : "You lost";
  if (unread(entry)) return "New in the chat";
  if (!entry.myTurn) return `Waiting for ${foes(entry)}`;
  return <>Your turn{entry.deadline ? <>, {<TimeLeft until={entry.deadline} />} left</> : null}</>;
}

/** How many played games are in view before the rest is asked for. */
const PLAYED_SHOWN = 5;
const played = (entry: OnlineEntry) => !!entry.gone || entry.status === "over";

function GameRows({ games, onOpen, onForget }: { games: OnlineEntry[]; onOpen: (entry: OnlineEntry) => void; onForget: (entry: OnlineEntry) => void }) {
  return (
    <ul className="games">
      {games.map((entry) => (
        <li key={entry.id}>
          <button className={entry.myTurn || unread(entry) || entry.rematch ? "game game-turn" : "game"} onClick={() => (entry.gone ? onForget(entry) : onOpen(entry))} data-game={entry.id}>
            <strong>{entry.status === "waiting" || !entry.names ? `A game for ${WORDS[entry.names?.length ?? 2]}` : `Against ${foes(entry)}`}</strong>
            <span>{standing(entry)}</span>
            <small>{entry.gone ? "Remove" : CLOCKS[entry.clock].name}</small>
          </button>
          {played(entry) && !entry.gone && (
            <button className="btn btn-icon" onClick={() => onForget(entry)} aria-label="Remove this game from the list" data-forget={entry.id}>
              <Sign name="close" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * This device's online games: the ones that go on under `title`, those that
 * wait for you first. The played ones have a heading of their own under it:
 * the last few, each with a cross to take it off the list.
 */
export function GameList({ title, games, onOpen, onForget }: { title: string; games: OnlineEntry[]; onOpen: (entry: OnlineEntry) => void; onForget: (entry: OnlineEntry) => void }) {
  const [all, setAll] = React.useState(false);
  const live = games.filter((g) => !played(g));
  const done = games.filter(played);
  return (
    <>
      {live.length > 0 && (
        <section className="setup-form" data-games>
          <h2>{title}</h2>
          <GameRows games={live} onOpen={onOpen} onForget={onForget} />
        </section>
      )}
      {done.length > 0 && (
        <section className="setup-form" data-played>
          <h2>Played</h2>
          <GameRows games={all ? done : done.slice(0, PLAYED_SHOWN)} onOpen={onOpen} onForget={onForget} />
          {done.length > PLAYED_SHOWN && !all && (
            <button className="btn" onClick={() => setAll(true)} data-played-all>
              Show all {done.length}
            </button>
          )}
        </section>
      )}
    </>
  );
}

/** The list of games, kept up to date with the server while it is on screen. */
export function useGames(): [OnlineEntry[], (entry: OnlineEntry) => void] {
  const [games, setGames] = React.useState(listGames);
  React.useEffect(() => {
    let on = true;
    const look = () => document.visibilityState === "visible" && refreshGames().then((list) => on && setGames(list));
    look();
    document.addEventListener("visibilitychange", look);
    return () => {
      on = false;
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return [games, (entry) => (forgetGame(entry.id), setGames(listGames()))];
}

function NameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  return (
    <label className="field">
      <span>Your name</span>
      <input value={name} maxLength={16} placeholder="Name" onChange={(e) => onChange(e.target.value)} data-name />
    </label>
  );
}

/** A choice out of a few, with a line under the chosen one. */
function Choice<T extends string | number>({ label, options, value, onChange, name }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void; name: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? "seg-on" : ""} onClick={() => onChange(v)} {...{ [`data-${name}`]: v }}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** The waiting room: games anyone can join, looked up again every few seconds while it is on screen. */
function useOpenGames(): OpenGame[] | null {
  const [open, setOpen] = React.useState<OpenGame[] | null>(null);
  React.useEffect(() => {
    let on = true;
    const look = () => document.visibilityState === "visible" && openGames().then((list) => on && setOpen(list), () => undefined);
    look();
    const timer = setInterval(look, 10_000);
    document.addEventListener("visibilitychange", look);
    return () => {
      on = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return open;
}

const PUSH_TEXT: Record<Exclude<PushState, "unsupported">, string> = {
  on: "This device tells you when it is your turn.",
  off: "This device can tell you when it is your turn.",
  install: "An iPhone can tell you when it is your turn once the game is on its Home Screen.",
  denied: "The browser blocks notifications for this site: allow them in its settings first.",
};

/** Notifications for this device, on or off. */
function Notify() {
  const [state, setState] = React.useState(pushState);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  if (state === "unsupported") return null;
  const turn = (on: boolean) => {
    setBusy(true);
    setError(null);
    (on ? enablePush() : disablePush()).catch((e) => setError(message(e))).finally(() => (setState(pushState()), setBusy(false)));
  };
  return (
    <section className="setup-form" data-notify={state}>
      <h2>Notifications</h2>
      <p className="note">{error ?? PUSH_TEXT[state]}</p>
      {(state === "on" || state === "off") && (
        <button className="btn" onClick={() => turn(state === "off")} disabled={busy} data-notify-turn>
          {state === "on" ? "Turn notifications off" : "Turn notifications on"}
        </button>
      )}
    </section>
  );
}

/** Online: your games, the waiting room, and a new game. */
export function Lobby({ onOpen, onJoin, onBack }: { onOpen: (entry: OnlineEntry) => void; onJoin: (id: string, invite: string) => void; onBack: () => void }) {
  const [games, forget] = useGames();
  const open = useOpenGames();
  const [name, setName] = React.useState(playerName);
  const [players, setPlayers] = React.useState(2);
  const [clock, setClock] = React.useState<Clock>("async");
  const [who, setWho] = React.useState<"link" | "anyone">("link");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const start = () => {
    setBusy(true);
    setError(null);
    storePlayerName(name);
    createGame({ clock, players, open: who === "anyone", name }).then(onOpen, (e) => (setError(message(e)), setBusy(false)));
  };
  // A game of this device is opened, not joined again.
  const mine = new Set(games.map((g) => g.id));
  const others = (open ?? []).filter((g) => !mine.has(g.id));
  return (
    <main className="setup" data-lobby>
      <h1>Play online</h1>
      <GameList title="Your games" games={games} onOpen={onOpen} onForget={forget} />
      <section className="setup-form" data-open-games>
        <h2>Waiting room</h2>
        {others.length > 0 ? (
          <ul className="games">
            {others.map((g) => (
              <li key={g.id}>
                <button className="game" onClick={() => onJoin(g.id, g.invite)} data-open-game={g.id}>
                  <strong>{listed(g.names)}</strong>
                  <span>
                    {g.taken} of {g.players} players
                  </span>
                  <small>{CLOCKS[g.clock].name}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">{open ? "Nobody waits for players now." : "Looking who waits for players."}</p>
        )}
      </section>
      <section className="setup-form">
        <h2>A new game</h2>
        <NameField name={name} onChange={setName} />
        <Choice label="Players" name="players" value={players} onChange={setPlayers} options={[2, 3, 4].map((n) => [n, `${n} players`])} />
        <Choice label="Pace" name="clock" value={clock} onChange={setClock} options={(Object.keys(CLOCKS) as Clock[]).map((c) => [c, CLOCKS[c].name])} />
        <p className="note">{CLOCKS[clock].text}</p>
        <Choice
          label="Who can join"
          name="who"
          value={who}
          onChange={setWho}
          options={[
            ["link", "Friends with a link"],
            ["anyone", "Anyone"],
          ]}
        />
        {who === "anyone" && <p className="note">The game stands in the waiting room until it is full.</p>}
        {error && (
          <p className="trouble" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-main" onClick={start} disabled={busy} data-invite>
          {who === "anyone" ? "Open the game" : players > 2 ? "Invite friends" : "Invite a friend"}
        </button>
        <button className="btn" onClick={onBack}>
          Back
        </button>
      </section>
      <Notify />
    </main>
  );
}

/** An invite link or a game from the waiting room was opened: who is in it, at what pace, and a name to join under. */
export function Join({ theme, id, invite, onOpen, onBack }: { theme: Theme; id: string; invite: string; onOpen: (entry: OnlineEntry) => void; onBack: () => void }) {
  const [preview, setPreview] = React.useState<InvitePreview | null>(null);
  const [name, setName] = React.useState(playerName);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let on = true;
    previewInvite(id, invite).then(
      (p) => on && setPreview(p),
      (e) => on && setError(message(e)),
    );
    return () => void (on = false);
  }, [id, invite]);
  const join = () => {
    setBusy(true);
    setError(null);
    storePlayerName(name);
    joinGame(id, invite, name).then(
      ({ entry }) => onOpen(entry),
      (e) => (setError(message(e)), setBusy(false)),
    );
  };
  const there = preview ? preview.names.filter((n, i): n is string => preview.taken[i] && !!n) : [];
  const size = WORDS[preview?.names.length ?? 2];
  return (
    <main className="setup" data-join>
      <h1>{theme.title}</h1>
      {preview && (
        <>
          <p>{there.length ? `${listed(there)} ${there.length > 1 ? "invite" : "invites"} you to a game for ${size}.` : `You are invited to a game for ${size}.`}</p>
          <p className="note">{CLOCKS[preview.clock].text}</p>
        </>
      )}
      {error && (
        <p className="trouble" role="alert">
          {error}
        </p>
      )}
      <section className="setup-form">
        {preview && <NameField name={name} onChange={setName} />}
        {preview && (
          <button className="btn btn-main" onClick={join} disabled={busy} data-join-yes>
            Join the game
          </button>
        )}
        <button className="btn" onClick={onBack}>
          {preview ? "Not now" : "Back"}
        </button>
      </section>
    </main>
  );
}

/** A link to send or copy, with what became of it. */
function LinkField({ link, label, said, onSaid }: { link: string; label: string; said: string; onSaid: (text: string) => void }) {
  const canShare = typeof navigator.share === "function";
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => onSaid("The link is copied."),
      () => onSaid("Copying did not work: select the link and copy it yourself."),
    );
  const share = () => navigator.share({ url: link }).catch(() => undefined);
  return (
    <>
      <input className="link" readOnly value={link} aria-label={label} onFocus={(e) => e.target.select()} data-link />
      <button className="btn btn-main" onClick={canShare ? share : copy} data-share>
        {canShare ? "Send the link" : "Copy the link"}
      </button>
      {canShare && (
        <button className="btn" onClick={copy}>
          Copy the link
        </button>
      )}
      <p className="note" aria-live="polite">
        {said}
      </p>
    </>
  );
}

/** The game waits for players: who is there, the link to send, and a way to call it off. */
export function Invite({ entry, view, onBack, onGone }: { entry: OnlineEntry; view: MatchView; onBack: () => void; onGone: () => void }) {
  const [said, setSaid] = React.useState("");
  const withdraw = () => withdrawGame(entry).then(onGone, (e) => setSaid(message(e)));
  const there = view.names.map((_, i) => i).filter((i) => view.taken[i] && i !== view.seat);
  const free = view.taken.filter((t) => !t).length;
  const host = there.length === 0;
  return (
    <main className="setup" data-waiting>
      <h1>{view.open ? "Waiting for players" : free > 1 ? "Invite friends" : "Invite a friend"}</h1>
      <p data-there>
        {there.length > 0 && `${listed(there.map((i) => nameOf(view.names, i)))} ${there.length > 1 ? "are" : "is"} here. `}
        {view.open ? "The game stands in the waiting room, and you can send this link too. " : free > 1 ? "Send this link to your friends. " : "Send this link to a friend. "}
        The game starts when {free > 1 ? `${WORDS[free]} more players have` : "one more player has"} joined.
      </p>
      <section className="setup-form">
        {view.invite && <LinkField link={inviteLink(entry.id, view.invite)} label="Invite link" said={said || `${CLOCKS[entry.clock].text} The link works for a week.`} onSaid={setSaid} />}
        <button className="btn" onClick={onBack}>
          Back
        </button>
        {host && (
          <button className="btn btn-danger" onClick={withdraw} data-withdraw>
            {view.open ? "Withdraw the game" : "Withdraw the invite"}
          </button>
        )}
      </section>
    </main>
  );
}

/** The chat of the table: what was said, and a line to say something. */
export function Chat({ view, names, busy, onSay, onClose }: { view: MatchView; names: string[]; busy: boolean; onSay: (text: string) => void; onClose: () => void }) {
  const [text, setText] = React.useState("");
  const end = React.useRef<HTMLLIElement>(null);
  React.useEffect(() => {
    markChatSeen(view.id, lastChat(view));
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [view.chat.length]);
  const say = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSay(text.trim());
    setText("");
  };
  return (
    <Modal title="Chat" onClose={onClose}>
      {view.chat.length === 0 && <p className="note">Nothing has been said yet.</p>}
      <ol className="chat" data-chat-lines>
        {view.chat.map((c) => (
          <li key={c.id} className={c.seat === view.seat ? "chat-mine" : undefined}>
            <strong>{c.seat === view.seat ? "You" : names[c.seat]}</strong> {c.text}
          </li>
        ))}
        <li ref={end} aria-hidden />
      </ol>
      <form className="chat-say" onSubmit={say}>
        <input value={text} maxLength={200} placeholder="Say something" aria-label="Say something" onChange={(e) => setText(e.target.value)} data-chat-text />
        <button className="btn btn-main" disabled={busy || !text.trim()} data-chat-send>
          Send
        </button>
      </form>
    </Modal>
  );
}

/** Play on from another device: a link that moves the seat there. */
export function Handover({ entry, onClose }: { entry: OnlineEntry; onClose: () => void }) {
  const [link, setLink] = React.useState<string | null>(null);
  const [said, setSaid] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const make = () => {
    setBusy(true);
    handoverLink(entry).then(setLink, (e) => setSaid(message(e))).finally(() => setBusy(false));
  };
  return (
    <Modal title="Play on another device" onClose={onClose}>
      <p>Open the link on the other device. From then on you play there, and this device is out of the game.</p>
      {link ? (
        <div className="menu">
          <LinkField link={link} label="Link for the other device" said={said || "The link works once."} onSaid={setSaid} />
        </div>
      ) : (
        <>
          {said && (
            <p className="trouble" role="alert">
              {said}
            </p>
          )}
          <div className="row">
            <button className="btn btn-main" onClick={make} disabled={busy} data-handover-make>
              Make the link
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

/** One online game, followed live: its view, and what this player can do in it. */
export function useOnlineGame(entry: OnlineEntry) {
  const [view, setView] = React.useState<MatchView | null>(null);
  const [connected, setConnected] = React.useState(true);
  const [gone, setGone] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // An answer and the live connection can cross: the newest view stays.
  const take = React.useCallback((v: MatchView) => setView((cur) => (cur && cur.version > v.version ? cur : v)), []);
  React.useEffect(() => {
    if (view) noteView(entry, view);
  }, [view]);
  React.useEffect(
    () =>
      watchGame(entry, {
        view: take,
        state: setConnected,
        gone: (text) => (forgetGame(entry.id), setGone(text)),
      }),
    [entry.id],
  );
  const sending = React.useRef(false);
  const run = (request: () => Promise<MatchView>) => {
    // One at a time: a second tap while a move is on its way does nothing.
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    request()
      .then(take, (e) => setError(message(e)))
      .finally(() => ((sending.current = false), setBusy(false)));
  };
  return {
    view,
    gone,
    busy,
    trouble: error ?? (connected ? null : "No connection to the server. Trying again."),
    move: (move: Move) => run(() => sendMove(entry, move)),
    standing: (on: boolean) => run(() => sendStanding(entry, on)),
    resign: () => run(() => sendResign(entry)),
    say: (text: string) => run(() => sendChat(entry, text)),
    /** Ask for a rematch, or go to the one that was asked for. */
    rematch: (open: (next: OnlineEntry) => void) => {
      if (sending.current) return;
      const asked = view?.rematch?.mine ? listGames().find((g) => g.id === view.rematch!.id) : undefined;
      if (asked) return open(asked);
      sending.current = true;
      setBusy(true);
      setError(null);
      rematch(entry)
        .then(open, (e) => setError(message(e)))
        .finally(() => ((sending.current = false), setBusy(false)));
    },
  };
}
