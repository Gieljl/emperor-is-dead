// The guide of the tutorial: one step at a time, on a card of its own that
// lies in the place of the hand, as the card that is played does. The map
// keeps its room. Where a step is about the hand, the card lies above it.

import { FACTIONS } from "../engine/data";
import { GameState, setsOf } from "../engine/engine";
import { PieceIcon } from "../pieces";
import { Theme } from "../themes/theme";
import { Lesson, Said, Step } from "./lessons";

interface Props {
  theme: Theme;
  lesson: Lesson;
  step: Step;
  index: number;
  words: Said;
  state: GameState;
  names: string[];
  /** The map is showing a power struggle: the step waits until it has. */
  waiting: boolean;
  /** The step before, or null where there is none to go back to. */
  onBack: (() => void) | null;
  onNext: () => void;
  /** At the end of a lesson that leaves a game to play: go on with it alone. */
  onPlayOn: (() => void) | null;
}

export function Guide(p: Props) {
  const last = p.index === p.lesson.steps.length - 1;
  return (
    <section className="guide" data-guide={p.index} data-at={p.words.at} aria-label="Tutorial">
      <header>
        <h3>{p.words.title}</h3>
        <small aria-label={`Step ${p.index + 1} of ${p.lesson.steps.length}`}>
          {p.index + 1}/{p.lesson.steps.length}
        </small>
      </header>
      <p aria-live="polite" data-guide-text>
        {p.words.text}
      </p>
      {p.step.k === "read" && p.step.figure === "powers" && <Powers theme={p.theme} />}
      {p.step.k === "read" && p.step.figure === "sets" && <Sets theme={p.theme} state={p.state} names={p.names} />}
      {p.step.k === "read" && (
        <div className="row">
          {p.onBack && (
            <button className="btn" onClick={p.onBack} disabled={p.waiting} data-guide-back>
              Back
            </button>
          )}
          {last && p.onPlayOn && (
            <button className="btn" onClick={p.onPlayOn} disabled={p.waiting} data-guide-play-on>
              Play on
            </button>
          )}
          <button className="btn btn-main" onClick={p.onNext} disabled={p.waiting} data-guide-next>
            {!last ? "Next" : p.onPlayOn ? "Next lesson" : "Finish"}
          </button>
        </div>
      )}
    </section>
  );
}

/** The three powers: the shape and colour of their followers. */
function Powers({ theme }: { theme: Theme }) {
  return (
    <ul className="guide-figure">
      {FACTIONS.map((f) => (
        <li key={f}>
          <PieceIcon theme={theme} faction={f} size={22} />
          <b>{theme.factions[f].name}</b>
        </li>
      ))}
    </ul>
  );
}

/** Each court laid out in complete sets: one follower of each power. */
function Sets({ theme, state, names }: { theme: Theme; state: GameState; names: string[] }) {
  return (
    <ul className="guide-figure">
      {state.players.map((p, i) => {
        const sets = setsOf(p.court);
        return (
          <li key={i}>
            <b>{names[i]}</b>
            <span className="guide-sets">
              {Array.from({ length: sets }, (_, n) => (
                <i key={n}>
                  {FACTIONS.map((f) => (
                    <PieceIcon key={f} theme={theme} faction={f} size={16} />
                  ))}
                </i>
              ))}
            </span>
            <span>
              {sets} {sets === 1 ? "set" : "sets"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
