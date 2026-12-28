import * as React from "react";
import { Saved } from "./saved";
import { Theme } from "./themes/theme";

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
export function Setup({ theme, onStart, onRules }: { theme: Theme; onStart: (saved: Saved) => void; onRules: () => void }) {
  const [count, setCount] = React.useState(2);
  const [names, setNames] = React.useState(() => [0, 1, 2, 3].map((i) => storedNames()[i] ?? ""));
  const start = () => {
    const clean = names.slice(0, count).map((n, i) => n.trim().slice(0, 16) || `Player ${i + 1}`);
    try {
      localStorage.setItem(NAMES_KEY, JSON.stringify(names.map((n) => n.trim().slice(0, 16))));
    } catch {
      /* no storage: asked again next time */
    }
    onStart({ v: 1, names: clean, seed: Math.floor(Math.random() * 2 ** 31), moves: [] });
  };
  return (
    <main className="setup">
      <h1>{theme.title}</h1>
      <p className="note">{theme.tagline}</p>
      <section className="setup-form">
        <h2>On one device</h2>
        <div className="seg" role="radiogroup" aria-label="Players">
          {[2, 3, 4].map((n) => (
            <button key={n} role="radio" aria-checked={count === n} className={count === n ? "seg-on" : ""} onClick={() => setCount(n)}>
              {n} players
            </button>
          ))}
        </div>
        {count === 4 && <p className="note">Four play in two teams: players 1 and 3 against 2 and 4.</p>}
        {names.slice(0, count).map((name, i) => (
          <label key={i} className="field">
            <span>Player {i + 1}</span>
            <input value={name} maxLength={16} placeholder={`Player ${i + 1}`} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
          </label>
        ))}
        <button className="btn btn-main" onClick={start} data-start>
          Start the game
        </button>
        <button className="btn" onClick={onRules}>
          How to play
        </button>
      </section>
    </main>
  );
}
