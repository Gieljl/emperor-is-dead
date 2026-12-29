import * as React from "react";
import { LEVELS, Level } from "./ai/ai";
import { Choice, GameList, NameField, listed, useGames, useOpenGames } from "./Online";
import { CLOCKS, Clock, OnlineEntry, createGame, onlineAvailable, playerName, storePlayerName } from "./online";
import { PieceIcon, Sign, SignName } from "./pieces";
import { FACTIONS } from "./engine/data";
import { Saved, replay } from "./saved";
import { nextStruggleText } from "./text";
import { Theme } from "./themes/theme";
import { LESSONS } from "./tutorial/lessons";

const NAMES_KEY = "emperor:names";
const storedNames = (): string[] => {
  try {
    const names = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "[]");
    return Array.isArray(names) ? names.filter((n) => typeof n === "string") : [];
  } catch {
    return [];
  }
};

/** The three pages of the start: the games that are going on, a new game on this device, and online play. */
export type CampTab = "games" | "device" | "online";
const TABS: { id: CampTab; name: string; sign: SignName }[] = [
  { id: "games", name: "In progress", sign: "games" },
  { id: "device", name: "This device", sign: "device" },
  { id: "online", name: "Online", sign: "online" },
];

/** The game kept on this device, in a few words: who plays, and how far it is. */
export function deviceGame(theme: Theme, saved: Saved): { title: string; standing: string; over: boolean } {
  const state = replay(saved).at(-1)!;
  const people = saved.names.filter((_, i) => !saved.computers?.[i]);
  const level = saved.computers?.find(Boolean);
  const title = saved.tutorial ? `Tutorial: ${LESSONS[saved.tutorial.lesson].name}` : people.length === 1 && level ? `Against the computer, ${level}` : listed(saved.names);
  return { title, standing: state.result ? "Finished" : nextStruggleText(theme, state), over: !!state.result };
}

/** At the foot of the start, always in sight: the game as it is chosen now, on one line, and the button that starts it. */
function StartBar({ line, note, error, children }: { line: string; note?: string | null; error?: string | null; children: React.ReactNode }) {
  return (
    <div className="start">
      <div className="start-in">
        <div className="start-what">
          <p className="start-line">{line}</p>
          {error ? (
            <p className="trouble" role="alert">
              {error}
            </p>
          ) : (
            note && <p className="note">{note}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * The start of every game, and where every game leads back to: the games in progress
 * (on this device and online), a new game on this device, and online play.
 */
export function Camp({
  theme,
  saved,
  first,
  onResume,
  onStart,
  onOpen,
  onJoin,
  onLessons,
  onRules,
  onSettings,
  onHome,
}: {
  theme: Theme;
  /** The game kept on this device, if any. */
  saved: Saved | null;
  /** The page it opens on; by default the games in progress if there are any, else a new game. */
  first?: CampTab | null;
  onResume: () => void;
  onStart: (saved: Saved) => void;
  onOpen: (entry: OnlineEntry) => void;
  onJoin: (id: string, invite: string) => void;
  onLessons: () => void;
  onRules: () => void;
  onSettings: () => void;
  onHome: () => void;
}) {
  const [games, forget] = useGames();
  const online = onlineAvailable();
  const kept = saved ? deviceGame(theme, saved) : null;
  const going = !!kept || games.length > 0;
  const [tab, setTab] = React.useState<CampTab>(() => {
    const t = first ?? "games";
    return (t === "games" && !going) || (t === "online" && !online) ? "device" : t;
  });
  // Another page starts at its top.
  const page = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [tab]);

  // A new game on this device.
  const [count, setCount] = React.useState(2);
  const [names, setNames] = React.useState(() => [0, 1, 2, 3].map((i) => storedNames()[i] ?? ""));
  /** Who plays each seat: a person, or the computer at a level. Alone at the start, so against the computer. */
  const [kinds, setKinds] = React.useState<(Level | null)[]>([null, "normal", "normal", "normal"]);
  const seats = kinds.slice(0, count);
  const persons = seats.filter((k) => !k).length;
  const start = () => {
    const several = seats.filter(Boolean).length > 1;
    const clean = names.slice(0, count).map((n, i) => (seats[i] ? (several ? `Computer ${i + 1}` : "Computer") : n.trim().slice(0, 16) || `Player ${i + 1}`));
    try {
      localStorage.setItem(NAMES_KEY, JSON.stringify(names.map((n) => n.trim().slice(0, 16))));
    } catch {
      /* no storage: asked again next time */
    }
    onStart({ v: 1, names: clean, computers: seats, seed: Math.floor(Math.random() * 2 ** 31), moves: [] });
  };
  const levels = [...new Set(seats.filter(Boolean))];
  const against = persons === count ? "people take turns" : persons === 1 ? `against the computer${levels.length === 1 ? `, ${levels[0]}` : ""}` : persons === 0 ? "the computer plays itself" : "people and the computer";

  // A new game online.
  const open = useOpenGames(tab === "online");
  const [name, setName] = React.useState(playerName);
  const [players, setPlayers] = React.useState(2);
  const [clock, setClock] = React.useState<Clock>("async");
  const [who, setWho] = React.useState<"link" | "anyone">("link");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const invite = () => {
    setBusy(true);
    setError(null);
    storePlayerName(name);
    createGame({ clock, players, open: who === "anyone", name }).then(onOpen, (e) => (setError(e instanceof Error ? e.message : "Something went wrong."), setBusy(false)));
  };
  // A game of this device is opened, not joined again.
  const mine = new Set(games.map((g) => g.id));
  const others = (open ?? []).filter((g) => !mine.has(g.id));
  const waiting = games.filter((g) => !g.gone && (g.myTurn || g.rematch)).length;

  return (
    <main className="camp" data-camp={tab}>
      <div className="camp-page" ref={page}>
        <div className="camp-in">
          <header className="camp-top">
            <button className="btn btn-icon" onClick={onHome} aria-label="Homepage" title="Homepage" data-home>
              <Sign name="home" size={24} />
            </button>
            <h1>Play</h1>
            <button className="btn btn-icon" onClick={onLessons} aria-label="Tutorial" title="Tutorial" data-lessons>
              <Sign name="learn" size={24} />
            </button>
            <button className="btn btn-icon" onClick={onRules} aria-label="Rulebook" title="Rulebook" data-rules>
              <Sign name="book" size={24} />
            </button>
            <button className="btn btn-icon" onClick={onSettings} aria-label="Settings" title="Settings" data-settings>
              <Sign name="gear" size={24} />
            </button>
          </header>
          <div className="tabs" role="tablist" aria-label="Play">
            {TABS.filter((t) => t.id !== "online" || online).map((t) => (
              <button key={t.id} role="tab" id={`camp-${t.id}`} aria-selected={tab === t.id} aria-controls="camp-panel" className={tab === t.id ? "tab tab-on" : "tab"} onClick={() => setTab(t.id)} {...{ [`data-${t.id === "online" ? "online" : `tab-${t.id}`}`]: "" }}>
                <Sign name={t.sign} />
                <span>
                  {t.name}
                  {t.id === "games" && waiting > 0 && (
                    <b className="count" aria-label={`${waiting} waiting for you`}>
                      {waiting}
                    </b>
                  )}
                </span>
              </button>
            ))}
          </div>

          <div className="tab-panel" role="tabpanel" id="camp-panel" aria-labelledby={`camp-${tab}`}>
            {tab === "games" &&
              (going ? (
                <>
                  {kept && (
                    <ul className="games">
                      <li>
                        <button className={kept.over ? "game" : "game game-turn"} onClick={onResume} data-resume>
                          <Sign name="device" />
                          <strong>{kept.title}</strong>
                          <span>{kept.standing}</span>
                          <small>{kept.over ? "Look" : "Continue"}</small>
                        </button>
                      </li>
                    </ul>
                  )}
                  <GameList games={games} onOpen={onOpen} onForget={forget} />
                </>
              ) : (
                <div className="camp-empty">
                  <p className="camp-print" aria-hidden="true">
                    {FACTIONS.map((f) => (
                      <PieceIcon key={f} theme={theme} faction={f} size={48} />
                    ))}
                  </p>
                  <p>No games in progress.</p>
                  <button className="btn btn-main" onClick={() => setTab("device")}>
                    New game
                  </button>
                </div>
              ))}

            {tab === "device" && (
              <section className="form">
                <h2>Players</h2>
                <div className="seg" role="radiogroup" aria-label="Players">
                  {[2, 3, 4].map((n) => (
                    <button key={n} role="radio" aria-checked={count === n} className={count === n ? "seg-on" : ""} onClick={() => setCount(n)}>
                      {n} players
                    </button>
                  ))}
                </div>
                {count === 4 && <p className="note">Four play in two teams: players 1 and 3 against 2 and 4.</p>}
                <h2>Who plays</h2>
                {names.slice(0, count).map((n, i) => (
                  <div key={i} className="field">
                    <Sign name={kinds[i] ? "computer" : "person"} />
                    <span>Player {i + 1}</span>
                    <select value={kinds[i] ?? ""} aria-label={`Who plays player ${i + 1}`} data-kind={i} onChange={(e) => setKinds(kinds.map((k, j) => (j === i ? (e.target.value as Level) || null : k)))}>
                      <option value="">A person</option>
                      {LEVELS.map((level) => (
                        <option key={level} value={level}>
                          Computer, {level}
                        </option>
                      ))}
                    </select>
                    {!kinds[i] && <input value={n} maxLength={16} aria-label={`Name of player ${i + 1}`} placeholder="Name" onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />}
                  </div>
                ))}
                {persons > 1 && <p className="note">People take turns on this device.</p>}
              </section>
            )}

            {tab === "online" && (
              <>
                <section className="form" data-open-games>
                  <h2>Waiting room</h2>
                  {others.length > 0 ? (
                    <ul className="games">
                      {others.map((g) => (
                        <li key={g.id}>
                          <button className="game" onClick={() => onJoin(g.id, g.invite)} data-open-game={g.id}>
                            <Sign name="person" />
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
                <section className="form">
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
                </section>
              </>
            )}
          </div>
        </div>
      </div>
      {tab === "device" && (
        <StartBar line={`${count} players, ${against}`} note={kept && !kept.over ? "This replaces your game in progress on this device." : null}>
          <button className="btn btn-main" onClick={start} data-start>
            Start the game
          </button>
        </StartBar>
      )}
      {tab === "online" && (
        <StartBar line={`${players} players, ${CLOCKS[clock].name.toLowerCase()}, ${who === "anyone" ? "anyone can join" : "friends with a link"}`} error={error}>
          <button className="btn btn-main" onClick={invite} disabled={busy} data-invite>
            {who === "anyone" ? "Open the game" : players > 2 ? "Invite friends" : "Invite a friend"}
          </button>
        </StartBar>
      )}
    </main>
  );
}
