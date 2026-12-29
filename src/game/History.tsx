// History: the whole game on one line to drag through, and told back move by move.

import * as React from "react";
import { FACTIONS } from "./engine/data";
import { PieceIcon, ResultDisc, Sign } from "./pieces";
import { Chapter, Told, chapterAt } from "./play/story";
import { resultText, struggleText } from "./text";
import { Picture } from "./Cards";
import { Did } from "./News";
import "./history.css";
import { GameState } from "./engine/engine";
import { Theme } from "./themes/theme";

/** What stands under the map while looking back: both off until the player turns them on, and then remembered. */
export interface View {
  time: boolean;
  log: boolean;
}
const VIEW_KEY = "emperor:look-back";
export function loadView(): View {
  try {
    const kept = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as Partial<View>;
    return { time: kept.time === true, log: kept.log === true };
  } catch {
    return { time: false, log: false };
  }
}
export function storeView(view: View) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    /* no storage: it lasts until the page closes */
  }
}

/** The least room for one move (px): a long game scrolls, so that every move can be told apart and touched. */
const CELL = 16;
/** Room at both ends for the frame around the move on the map (px). */
const PAD = 8;
/** This near an end of the view (px), the dragged frame takes the timeline along. */
const EDGE = 28;

interface Props {
  theme: Theme;
  names: string[];
  story: Chapter[];
  /** The position on the map: 0 is the start of the game, before the first move. */
  at: number;
  onGo: (step: number) => void;
}

/**
 * The game on one line: a bar with the power struggles and how each ended, and under it a row for each
 * player with a mark at every move, a small card for a card played and a dot for a pass.
 * The frame around the move on the map can be dragged.
 */
export function Timeline({ theme, names, story, at, onGo }: Props) {
  const moves = React.useMemo(() => story.flatMap((c) => c.moves), [story]);
  const steps = moves.length;
  const view = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(300);
  React.useLayoutEffect(() => {
    const measure = () => setWidth(view.current?.clientWidth || 300);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(view.current!);
    return () => ro.disconnect();
  }, []);
  const cell = Math.max(CELL, (width - 2 * PAD) / Math.max(1, steps));
  /** The left edge of the room of a move. */
  const x = (step: number) => PAD + (step - 1) * cell;
  const current = chapterAt(story, at);

  /** Where the finger is while it drags, and the clock that scrolls on at an end of the view. */
  const drag = React.useRef<{ x: number; timer: number } | null>(null);
  // The move on the map stays in view, in the middle where it can; not while the frame is dragged, or it would slip from under the finger.
  const centre = () => {
    if (view.current && !drag.current) view.current.scrollLeft = x(at + 0.5) - width / 2;
  };
  React.useLayoutEffect(centre, [at, cell, width]);
  /** To the move at this place on the screen. */
  const to = (clientX: number) => {
    const { left } = view.current!.getBoundingClientRect();
    const n = Math.floor((clientX - left + view.current!.scrollLeft - PAD) / cell) + 1;
    onGo(Math.max(1, Math.min(steps, n)));
  };
  /** Some browsers send a click to the strip after a drag, which has by then scrolled. */
  const letGoAt = React.useRef(0);
  const latest = React.useRef(to);
  latest.current = to;
  const release = () => {
    if (drag.current) window.clearInterval(drag.current.timer);
    drag.current = null;
  };
  React.useEffect(() => release, []);
  const letGo = () => {
    release();
    centre();
    letGoAt.current = Date.now();
  };
  const grab = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    release();
    const timer = window.setInterval(() => {
      const box = view.current;
      if (!box || !drag.current) return;
      const { left, right } = box.getBoundingClientRect();
      const was = box.scrollLeft;
      if (drag.current.x < left + EDGE) box.scrollLeft -= cell;
      else if (drag.current.x > right - EDGE) box.scrollLeft += cell;
      if (box.scrollLeft !== was) latest.current(drag.current.x);
    }, 70);
    drag.current = { x: e.clientX, timer };
    to(e.clientX);
  };
  const dragging = {
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    onPointerDown: grab,
    onPointerMove: (e: React.PointerEvent) => {
      if (!drag.current) return;
      drag.current.x = e.clientX;
      to(e.clientX);
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
  };

  return (
    <div className="tl" data-timeline>
      <div className="tl-names" aria-hidden="true">
        <span>Struggle</span>
        {names.map((name, i) => (
          <span key={i}>{name}</span>
        ))}
      </div>
      <div className="tl-view" ref={view}>
        <div className="tl-strip" style={{ width: 2 * PAD + cell * steps, "--rows": names.length } as React.CSSProperties} onClick={(e) => Date.now() - letGoAt.current > 300 && to(e.clientX)}>
          {story.map((c) => (
            <span key={c.n} className={c === current ? "tl-field tl-field-on" : "tl-field"} style={{ left: x(c.moves[0].step), width: c.moves.length * cell - 2 }} />
          ))}
          {names.slice(1).map((_, i) => (
            <i key={i} className="tl-row" style={{ "--row": i + 1 } as React.CSSProperties} />
          ))}
          {moves.map((m) => (
            <i key={m.step} className={m.play ? "tl-mark tl-card" : m.summon ? "tl-mark" : "tl-mark tl-pass"} style={{ left: x(m.step + 0.5), "--row": m.seat } as React.CSSProperties} />
          ))}
          {/* The follower taken to the court after a card is a step of its own: its piece. */}
          {moves.map(
            (m) =>
              m.summon && (
                <i key={m.step} className="tl-mark tl-got" style={{ left: x(m.step + 0.5), "--row": m.seat } as React.CSSProperties}>
                  <PieceIcon theme={theme} faction={m.summon.faction} size={9} />
                </i>
              ),
          )}
          {at > 0 && <i className="tl-here" style={{ left: x(at + 0.5) }} data-here {...dragging} />}
          <div
            className="tl-bar"
            role="slider"
            tabIndex={0}
            aria-label="Moment in the game"
            aria-valuemin={0}
            aria-valuemax={steps}
            aria-valuenow={at}
            aria-valuetext={at === 0 ? "The start of the game" : `Struggle ${current!.n + 1}, move ${at} of ${steps}`}
            {...dragging}
          >
            <i className="tl-done" style={{ width: Math.max(0, x(at + 0.5)) }} />
            {story.map((c) => {
              const from = c.moves[0].step;
              return (
                <span key={c.n} className={c === current ? "tl-part tl-part-on" : "tl-part"} style={{ left: x(from), width: c.moves.length * cell }}>
                  <b>{c.n + 1}</b>
                  {c.result && <ResultDisc theme={theme} result={c.result} size={14} />}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A move as the log tells it: the card that was played, who played it, and what it did. */
function Move({ theme, names, move, brief }: { theme: Theme; names: string[]; move: Told; brief?: boolean }) {
  // A step that is only the follower taken to the court.
  if (!move.play && move.summon) return <Summoned theme={theme} names={names} move={move} />;
  return (
    <>
      <span className={move.play ? "told-card" : "told-card told-none"}>{move.play && <Picture theme={theme} card={move.play.card} />}</span>
      <span className="told-what">
        <span>
          <b>{names[move.seat]}</b>
          {!move.play && " passes"}
        </span>
        {move.play && <span>{theme.cards[move.play.card].name}</span>}
        {!brief && move.play && <Did theme={theme} effect={move.play.effect} />}
      </span>
    </>
  );
}

/** The follower a player took to the court after a card: a move of its own in the log, with the piece where a card has its picture. */
function Summoned({ theme, names, move }: { theme: Theme; names: string[]; move: Told }) {
  return (
    <>
      <span className="told-card told-piece">
        <PieceIcon theme={theme} faction={move.summon!.faction} size={22} />
      </span>
      <span className="told-what">
        <span>
          <b>{names[move.seat]}</b> summons
        </span>
        <Did theme={theme} summon={move.summon} />
      </span>
    </>
  );
}

/** How a power struggle ended, under the move that decided it. */
function Outcome({ theme, move }: { theme: Theme; move: Told }) {
  const s = move.struggle!;
  return (
    <p className="told-end">
      <span className="told-card told-disc">
        <ResultDisc theme={theme} result={s.result} size={26} />
      </span>
      <span className="told-what">{struggleText(theme, s.region, s.result)}</span>
      <span className="told-tally">
        {FACTIONS.map((f) => (
          <span key={f} aria-label={`${s.followers[f]} ${theme.factions[f].name}`}>
            <PieceIcon theme={theme} faction={f} size={14} /> {s.followers[f]}
          </span>
        ))}
      </span>
    </p>
  );
}

/** The game told back: a heading for each power struggle, a row for each move. A tap on a row shows that moment on the map. */
export function Log({ theme, names, story, at, onGo, last }: Props & { last: GameState }) {
  const box = React.useRef<HTMLDivElement>(null);
  // The move on the map stays in the middle of the list.
  React.useLayoutEffect(() => {
    const list = box.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list) return;
    if (!row) list.scrollTop = 0;
    else list.scrollTop += row.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - row.offsetHeight) / 2;
  }, [at, story]);

  return (
    <div className="story" ref={box} data-log aria-label="Every move of the game">
      {story.map((c) => (
        <section key={c.n}>
          <h3>
            <span>
              Struggle {c.n + 1} <small>{theme.regions[c.region]}</small>
            </span>
            {c.result && <ResultDisc theme={theme} result={c.result} size={18} />}
          </h3>
          <ol>
            {c.moves.map((m) => (
              <li key={m.step}>
                <button className={m.step === at ? "told told-on" : "told"} aria-current={m.step === at ? "step" : undefined} onClick={() => onGo(m.step)} data-told={m.step}>
                  <Move theme={theme} names={names} move={m} />
                </button>
                {m.struggle && <Outcome theme={theme} move={m} />}
                {m.end && <p className="told-end told-last">{resultText(theme, names, last, m.end)}</p>}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/**
 * What stands under the map while looking back: the move on the map between two arrows. With the timeline
 * turned on it stands under that; with the log too, which marks the move itself, it stands between the arrows.
 */
export function LookBack({ view, onLeave, ...props }: Props & { view: View; onLeave: () => void }) {
  const moves = React.useMemo(() => props.story.flatMap((c) => c.moves), [props.story]);
  const steps = moves.length;
  const { at, onGo } = props;
  // The arrow keys step and Escape leaves, wherever the focus is; not under a popup.
  const keys = React.useRef({ at, steps, onGo, onLeave });
  keys.current = { at, steps, onGo, onLeave };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".backdrop")) return;
      const { at, steps, onGo, onLeave } = keys.current;
      if (e.key === "Escape") return onLeave();
      const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : -1;
      if (to < 0 || to > steps || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      onGo(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (view.log && !view.time) return null;
  const now = moves[at - 1];
  return (
    <div className="look" data-look>
      <div className="look-bar">
        <button className="btn btn-icon" onClick={() => onGo(at - 1)} disabled={at === 0} aria-label="Earlier" data-earlier>
          <Sign name="prev" />
        </button>
        {view.time && view.log ? (
          <Timeline {...props} />
        ) : (
          <div className="told look-now" data-now>
            {now ? <Move theme={props.theme} names={props.names} move={now} brief /> : <span className="told-what">The start of the game</span>}
          </div>
        )}
        <button className="btn btn-icon" onClick={() => onGo(at + 1)} disabled={at === steps} aria-label="Later" data-later>
          <Sign name="next" />
        </button>
      </div>
      {view.time && !view.log && <Timeline {...props} />}
    </div>
  );
}
