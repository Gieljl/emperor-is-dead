import * as React from "react";
import type { Move } from "./engine/engine";
import { CLOCKS, Clock, InvitePreview, MatchView, OnlineEntry, createGame, forgetGame, inviteLink, joinGame, listGames, nameOf, noteView, playerName, previewInvite, refreshGames, sendMove, sendResign, sendStanding, storePlayerName, timeLeft, watchGame, withdrawGame } from "./online";
import { Theme } from "./themes/theme";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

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
const foes = (entry: OnlineEntry) => others(entry).map((i) => nameOf(entry.names, i)).join(" and ");

/** How a game stands, in a few words, for the list. */
function standing(entry: OnlineEntry): React.ReactNode {
  if (entry.gone) return "No longer kept";
  if (entry.status === "waiting") return "Invite not accepted yet";
  if (entry.status === "over") return entry.won ? "You won" : "You lost";
  if (!entry.myTurn) return `Waiting for ${foes(entry)}`;
  return <>Your turn{entry.deadline ? <>, {<TimeLeft until={entry.deadline} />} left</> : null}</>;
}

/** This device's online games: the ones that wait for you first. */
export function GameList({ games, onOpen, onForget }: { games: OnlineEntry[]; onOpen: (entry: OnlineEntry) => void; onForget: (entry: OnlineEntry) => void }) {
  return (
    <ul className="games">
      {games.map((entry) => (
        <li key={entry.id}>
          <button className={entry.myTurn ? "game game-turn" : "game"} onClick={() => (entry.gone ? onForget(entry) : onOpen(entry))} data-game={entry.id}>
            <strong>{entry.status === "waiting" || !entry.names ? "A game for two" : `Against ${foes(entry)}`}</strong>
            <span>{standing(entry)}</span>
            <small>{entry.gone ? "Remove" : CLOCKS[entry.clock].name}</small>
          </button>
        </li>
      ))}
    </ul>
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

/** Online: your games, and a new one to invite a friend to. */
export function Lobby({ onOpen, onBack }: { onOpen: (entry: OnlineEntry) => void; onBack: () => void }) {
  const [games, forget] = useGames();
  const [name, setName] = React.useState(playerName);
  const [clock, setClock] = React.useState<Clock>("async");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const start = () => {
    setBusy(true);
    setError(null);
    storePlayerName(name);
    createGame(clock, name).then(
      ({ entry }) => onOpen(entry),
      (e) => (setError(message(e)), setBusy(false)),
    );
  };
  return (
    <main className="setup" data-lobby>
      <h1>Play online</h1>
      <p className="note">Invite a friend with a link. Nobody needs an account.</p>
      {games.length > 0 && (
        <section className="setup-form">
          <h2>Your games</h2>
          <GameList games={games} onOpen={onOpen} onForget={forget} />
        </section>
      )}
      <section className="setup-form">
        <h2>A new game for two</h2>
        <NameField name={name} onChange={setName} />
        <div className="seg" role="radiogroup" aria-label="Pace">
          {(Object.keys(CLOCKS) as Clock[]).map((c) => (
            <button key={c} role="radio" aria-checked={clock === c} className={clock === c ? "seg-on" : ""} onClick={() => setClock(c)} data-clock={c}>
              {CLOCKS[c].name}
            </button>
          ))}
        </div>
        <p className="note">{CLOCKS[clock].text}</p>
        {error && (
          <p className="trouble" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-main" onClick={start} disabled={busy} data-invite>
          Invite a friend
        </button>
        <button className="btn" onClick={onBack}>
          Back
        </button>
      </section>
    </main>
  );
}

/** A friend opened an invite link: who asks, at what pace, and a name to join under. */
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
  const host = preview?.names.find((n, i) => i !== preview.seat && n);
  return (
    <main className="setup" data-join>
      <h1>{theme.title}</h1>
      {preview && (
        <>
          <p>{host ? `${host} invites you to a game for two.` : "You are invited to a game for two."}</p>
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

/** The host waits for a friend: the link to send, and a way to call it off. */
export function Invite({ entry, onBack, onGone }: { entry: OnlineEntry; onBack: () => void; onGone: () => void }) {
  const link = inviteLink(entry);
  const [said, setSaid] = React.useState("");
  const canShare = typeof navigator.share === "function";
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setSaid("The link is copied."),
      () => setSaid("Copying did not work: select the link and copy it yourself."),
    );
  const share = () => navigator.share({ url: link }).catch(() => undefined);
  const withdraw = () =>
    withdrawGame(entry).then(onGone, (e) => setSaid(message(e)));
  return (
    <main className="setup" data-waiting>
      <h1>Invite a friend</h1>
      <p>Send this link to a friend. The game starts when they open it and join.</p>
      <section className="setup-form">
        <input className="link" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} data-link />
        <button className="btn btn-main" onClick={canShare ? share : copy} data-share>
          {canShare ? "Send the link" : "Copy the link"}
        </button>
        {canShare && (
          <button className="btn" onClick={copy}>
            Copy the link
          </button>
        )}
        <p className="note" aria-live="polite">
          {said || `${CLOCKS[entry.clock].text} The link works for a week.`}
        </p>
        <button className="btn" onClick={onBack}>
          Back
        </button>
        <button className="btn btn-danger" onClick={withdraw} data-withdraw>
          Withdraw the invite
        </button>
      </section>
    </main>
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
  };
}
