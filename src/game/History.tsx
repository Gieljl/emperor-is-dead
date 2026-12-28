// History: the whole game on one line to drag through, and told back move by move.

import * as React from "react";
import { FACTIONS } from "./engine/data";
import { PieceIcon, ResultDisc, Sign } from "./pieces";
import { Chapter, Told, chapterAt } from "./play/story";
import { effectText, resultText, struggleText } from "./text";
import { GameState } from "./engine/engine";
import { Theme } from "./themes/theme";

const LOG_KEY = "emperor:history-log";
/** Whether the log is open under the map on a phone: the game remembers it. */
export function loadLogOpen(): boolean {
  try {
    return localStorage.getItem(LOG_KEY) !== "0";
  } catch {
    return true;
  }
}
export function storeLogOpen(open: boolean) {
  try {
    localStorage.setItem(LOG_KEY, open ? "1" : "0");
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
          {names.map((_, i) => (
            <i key={i} className="tl-row" style={{ "--row": i } as React.CSSProperties} />
          ))}
          {moves.map((m) => (
            <i key={m.step} className={m.play ? "tl-mark tl-card" : "tl-mark tl-pass"} style={{ left: x(m.step + 0.5), "--row": m.seat } as React.CSSProperties} />
          ))}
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
            {story.map((c) => {
              const from = c.moves[0].step;
              return (
                <span key={c.n} className={c === current ? "tl-part tl-part-on" : "tl-part"} style={{ left: x(from), width: c.moves.length * cell - 2 }}>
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

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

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

  const row = (m: Told) => {
    const on = m.step === at;
    return (
      <li key={m.step}>
        <button className={on ? "told told-on" : "told"} aria-current={on ? "step" : undefined} onClick={() => onGo(m.step)} data-told={m.step}>
          <span className="told-who">{names[m.seat]}</span>
          <span className="told-what">
            {m.play ? (
              <>
                <b>{theme.cards[m.play.card].name}</b>
                <small>{capital(effectText(theme, m.play.effect))}.</small>
              </>
            ) : (
              <span className="told-pass">Passes</span>
            )}
            {m.summon && (
              <small>
                Summons the {theme.factions[m.summon.faction].name} follower from {theme.regions[m.summon.region]}.
              </small>
            )}
          </span>
          {m.summon && <PieceIcon theme={theme} faction={m.summon.faction} />}
        </button>
        {m.struggle && (
          <p className="told-end">
            <span>{struggleText(theme, m.struggle.region, m.struggle.result)}</span>
            <span className="told-tally">
              {FACTIONS.map((f) => (
                <span key={f} aria-label={`${m.struggle!.followers[f]} ${theme.factions[f].name}`}>
                  <PieceIcon theme={theme} faction={f} size={14} /> {m.struggle!.followers[f]}
                </span>
              ))}
            </span>
          </p>
        )}
        {m.end && <p className="told-end">{resultText(theme, names, last, m.end)}</p>}
      </li>
    );
  };

  return (
    <div className="story" ref={box} data-log aria-label="Every move of the game">
      {story.map((c) => (
        <section key={c.n}>
          <h3>
            <span>
              Struggle {c.n + 1}: {theme.regions[c.region]}
            </span>
            {c.result && <ResultDisc theme={theme} result={c.result} size={18} />}
          </h3>
          <ol>{c.moves.map(row)}</ol>
        </section>
      ))}
    </div>
  );
}

/** What stands in place of the hand while looking back: the timeline between two arrows, and the way back. */
export function LookBack({ logOpen, onLog, onLeave, ...props }: Props & { logOpen: boolean; onLog: (open: boolean) => void; onLeave: () => void }) {
  const steps = props.story.reduce((n, c) => n + c.moves.length, 0);
  const { at, onGo } = props;
  // The arrow keys step, wherever the focus is; not under a popup.
  const keys = React.useRef({ at, steps, onGo });
  keys.current = { at, steps, onGo };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".backdrop")) return;
      const { at, steps, onGo } = keys.current;
      const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : -1;
      if (to < 0 || to > steps || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      onGo(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="look">
      <div className="look-time">
        <button className="btn btn-icon" onClick={() => onGo(at - 1)} disabled={at === 0} aria-label="Earlier" data-earlier>
          <Sign name="prev" />
        </button>
        <Timeline {...props} />
        <button className="btn btn-icon" onClick={() => onGo(at + 1)} disabled={at === steps} aria-label="Later" data-later>
          <Sign name="next" />
        </button>
      </div>
      <div className="row">
        <button className="btn look-log" aria-pressed={logOpen} onClick={() => onLog(!logOpen)} data-log-button>
          Log
        </button>
        <button className="btn btn-main" onClick={onLeave}>
          Back to the game
        </button>
      </div>
    </div>
  );
}
