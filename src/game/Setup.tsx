import * as React from "react";
import { AddToHome } from "./AddToHome";
import { LEVELS, Level } from "./ai/ai";
import { isStandalone } from "./device";
import { Modal } from "./Modal";
import { GameList, useGames } from "./Online";
import { OnlineEntry, onlineAvailable } from "./online";
import { Saved } from "./saved";
import { Theme } from "./themes/theme";
import { LESSONS, LESSON_IDS, LessonId, lessonsDone, startLesson } from "./tutorial/lessons";

const NAMES_KEY = "emperor:names";
const storedNames = (): string[] => {
  try {
    const names = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "[]");
    return Array.isArray(names) ? names.filter((n) => typeof n === "string") : [];
  } catch {
    return [];
  }
};

/** The start: how many play on this device, and what they are called. */
export function Setup({ theme, onStart, onRules, onOnline, onOpen }: { theme: Theme; onStart: (saved: Saved) => void; onRules: () => void; onOnline: () => void; onOpen: (entry: OnlineEntry) => void }) {
  const [games, forget] = useGames();
  const [count, setCount] = React.useState(2);
  const [names, setNames] = React.useState(() => [0, 1, 2, 3].map((i) => storedNames()[i] ?? ""));
  /** Who plays each seat: a person, or the computer at a level. Alone at the start, so against the computer. */
  const [kinds, setKinds] = React.useState<(Level | null)[]>([null, "normal", "normal", "normal"]);
  const [install, setInstall] = React.useState(false);
  const [lessons, setLessons] = React.useState(false);
  /** Someone who never finished a lesson is offered the tutorial first. */
  const [isNew] = React.useState(() => lessonsDone().length === 0);
  const learn = (id: LessonId) => onStart(startLesson(id, names[0].trim().slice(0, 16) || "Player 1"));
  const start = () => {
    const computers = kinds.slice(0, count);
    const several = computers.filter(Boolean).length > 1;
    const clean = names.slice(0, count).map((n, i) => (computers[i] ? (several ? `Computer ${i + 1}` : "Computer") : n.trim().slice(0, 16) || `Player ${i + 1}`));
    try {
      localStorage.setItem(NAMES_KEY, JSON.stringify(names.map((n) => n.trim().slice(0, 16))));
    } catch {
      /* no storage: asked again next time */
    }
    onStart({ v: 1, names: clean, computers, seed: Math.floor(Math.random() * 2 ** 31), moves: [] });
  };
  return (
    <main className="setup">
      <img className="setup-logo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
      <h1>{theme.title}</h1>
      <p className="note">{theme.tagline}</p>
      {games.length > 0 && (
        <section className="setup-form">
          <h2>Your online games</h2>
          <GameList games={games} onOpen={onOpen} onForget={forget} />
        </section>
      )}
      {isNew && (
        <section className="setup-form" data-new-here>
          <h2>New here?</h2>
          <p className="note">Two short lessons on the map teach you the game.</p>
          <button className="btn btn-main" onClick={() => learn("first")} data-learn>
            Learn to play
          </button>
        </section>
      )}
      <section className="setup-form">
        <h2>A new game</h2>
        <div className="seg" role="radiogroup" aria-label="Players">
          {[2, 3, 4].map((n) => (
            <button key={n} role="radio" aria-checked={count === n} className={count === n ? "seg-on" : ""} onClick={() => setCount(n)}>
              {n} players
            </button>
          ))}
        </div>
        {count === 4 && <p className="note">Four play in two teams: players 1 and 3 against 2 and 4.</p>}
        {names.slice(0, count).map((name, i) => (
          <div key={i} className="field">
            <span>Player {i + 1}</span>
            <select value={kinds[i] ?? ""} aria-label={`Who plays player ${i + 1}`} data-kind={i} onChange={(e) => setKinds(kinds.map((k, j) => (j === i ? (e.target.value as Level) || null : k)))}>
              <option value="">A person</option>
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  Computer, {level}
                </option>
              ))}
            </select>
            {!kinds[i] && <input value={name} maxLength={16} aria-label={`Name of player ${i + 1}`} placeholder="Name" onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />}
          </div>
        ))}
        {kinds.slice(0, count).filter((k) => !k).length > 1 && <p className="note">People take turns on this device.</p>}
        <button className={isNew ? "btn" : "btn btn-main"} onClick={start} data-start>
          Start the game
        </button>
        {onlineAvailable() && (
          <button className="btn" onClick={onOnline} data-online>
            Play online with a friend
          </button>
        )}
        <button className="btn" onClick={onRules}>
          How to play
        </button>
        {!isNew && (
          <button className="btn" onClick={() => setLessons(true)} data-lessons>
            Tutorial
          </button>
        )}
        {!isStandalone() && (
          <button className="btn" onClick={() => setInstall(true)} data-install-guide>
            Add to Home Screen
          </button>
        )}
      </section>
      {lessons && (
        <Modal title="Tutorial" onClose={() => setLessons(false)}>
          <ol className="lessons">
            {LESSON_IDS.map((id, i) => (
              <li key={id}>
                <button className="btn" onClick={() => learn(id)} data-lesson={id}>
                  {i + 1}. {LESSONS[id].name}
                </button>
                <p className="note">{LESSONS[id].about}</p>
              </li>
            ))}
          </ol>
        </Modal>
      )}
      {install && (
        <Modal title="Add to Home Screen" onClose={() => setInstall(false)} wide>
          <AddToHome theme={theme} />
        </Modal>
      )}
    </main>
  );
}
