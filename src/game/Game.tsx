import * as React from "react";
import { chooseMove } from "./ai/ai";
import { Board } from "./Board";
import { CardId, FACTIONS, RegionId } from "./engine/data";
import { GameState, Move, Summon, afterEffect, applyMove, contested, summonsOf, teamsOf } from "./engine/engine";
import { ARRAKIS } from "./map/arrakis";
import { GROUND, PIECE } from "./map/draw";
import { Modal } from "./Modal";
import { PieceIcon, Sign } from "./pieces";
import { Pick, nextPicks, previewOf, samePick, waysOf } from "./play/picks";
import { Rulebook } from "./Rulebook";
import { Saved, loadSaved, replay, storeSaved } from "./saved";
import { Setup } from "./Setup";
import { eventText, leaderText, promptText, resultText, struggleText } from "./text";
import { Theme } from "./themes/theme";
import { ZoomPan } from "./ZoomPan";

/**
 * The whole game. It opens the game kept on this device, and keeps it there. The trial
 * version gives `start`, a game to open instead (null for the start screen), and keeps nothing.
 */
export function Game({ theme, start }: { theme: Theme; start?: Saved | null }) {
  const keep = start === undefined;
  const [saved, setSaved] = React.useState<Saved | null>(() => (keep ? loadSaved() : start));
  const [rules, setRules] = React.useState(false);
  React.useEffect(() => {
    if (keep) storeSaved(saved);
  }, [keep, saved]);
  return (
    <>
      {saved ? <Table theme={theme} saved={saved} onChange={setSaved} onRules={() => setRules(true)} /> : <Setup theme={theme} onStart={setSaved} onRules={() => setRules(true)} />}
      {rules && <Rulebook theme={theme} onClose={() => setRules(false)} />}
    </>
  );
}

/** How long the computer waits before it moves, so that its move can be followed. */
export const pace = { think: 900 };

/** The card in hand and what was tapped for it so far. */
interface Sel {
  /** Which card of the hand: a player has two Assembles. */
  index: number;
  card: CardId;
  picks: Pick[];
  summon: Summon | null;
}

type Popup = null | "menu" | "history" | "pass" | "struggle" | "leave";

function Table({ theme, saved, onChange, onRules }: { theme: Theme; saved: Saved; onChange: (s: Saved | null) => void; onRules: () => void }) {
  const states = React.useMemo(() => replay(saved), [saved]);
  const live = states.at(-1)!;
  const names = saved.names;
  const [sel, setSel] = React.useState<Sel | null>(null);
  /** Looking back: the number of the position on screen. */
  const [back, setBack] = React.useState<number | null>(null);
  const [popup, setPopup] = React.useState<Popup>(null);

  const seat = live.turn;
  const looking = back !== null;
  const ways = React.useMemo(() => (sel ? waysOf(live, seat, sel.card) : []), [live, seat, sel?.card]);
  const step = sel ? nextPicks(ways, sel.picks) : null;
  const effect = step?.done ?? null;
  const after = effect ? afterEffect(live, effect) : null;
  const summons = after ? summonsOf(after) : [];
  const move: Move | null = sel && effect && (sel.summon || !summons.length) ? { t: "play", seat, card: sel.card, effect, summon: sel.summon } : null;
    const shown: GameState = looking ? states[back] : move ? applyMove(live, move) : (after ?? (sel ? previewOf(live, sel.card, sel.picks) : live));

  const commit = (m: Move) => {
    const next = applyMove(live, m);
    onChange({ ...saved, moves: [...saved.moves, m] });
    setSel(null);
    setPopup(next.events.some((e) => e.t === "struggle") && !next.result ? "struggle" : null);
  };
  // The computer moves when it is its turn and nothing else asks for attention.
  const computer = live.result ? null : (saved.computers?.[seat] ?? null);
  const commitRef = React.useRef(commit);
  commitRef.current = commit;
  React.useEffect(() => {
    if (!computer || looking || popup) return;
    const timer = setTimeout(() => commitRef.current(chooseMove(live, computer)), pace.think);
    return () => clearTimeout(timer);
  }, [computer, looking, popup, live]);
  /** Taking back goes to the last move of a person: the computer's answers go with it. */
  const takeBack = () => {
    const moves = [...saved.moves];
    while (moves.length) if (!saved.computers?.[moves.pop()!.seat]) break;
    onChange({ ...saved, moves });
    setSel(null);
    setPopup(null);
  };
  const pass = () => (live.passes === names.length - 1 ? setPopup("pass") : commit({ t: "pass", seat }));
  const stepBack = () => sel && setSel(sel.summon ? { ...sel, summon: null } : sel.picks.length ? { ...sel, picks: sel.picks.slice(0, -1) } : null);
  const onPick = (p: Pick) => {
    if (!sel || looking) return;
    if (!effect) setSel({ ...sel, picks: [...sel.picks, p] });
    else if (p.k === "piece") setSel({ ...sel, summon: { region: p.region, faction: p.faction } });
  };

  const choices: Pick[] = looking || !sel || move ? [] : effect ? summons.map((s) => ({ k: "piece", ...s })) : step!.choices;
  const chosen: Pick[] = sel && !effect ? sel.picks : [];
  const prompt = looking
    ? `Looking back: ${back === 0 ? "the start of the game" : `after move ${back} of ${states.length - 1}`}.`
    : live.result
      ? ""
      : !sel
        ? computer
          ? `${names[seat]} is thinking.`
          : live.players[seat].hand.length
            ? `${names[seat]}: play a card or pass.`
          : `${names[seat]} has no cards left, and passes.`
        : move
          ? `${theme.cards[sel.card].name}${sel.summon ? `, and ${names[seat]} summons the ${theme.factions[sel.summon.faction].name} follower from ${theme.regions[sel.summon.region]}` : ""}. Confirm?`
          : effect
            ? `${effect.t === "none" ? `${theme.cards[sel.card].name} has no effect now. ` : ""}Choose a follower to summon to your court.`
            : promptText(theme, live, sel.card, sel.picks, step!.choices);

  const struggle = live.events.find((e) => e.t === "struggle");
  const last = live.events.filter((e) => e.t !== "end").map((e) => eventText(theme, names, e, live));

  return (
    <div className="table" data-turn={seat} data-over={live.result ? "" : undefined}>
      <header className="bar">
        <button className="btn btn-icon" onClick={() => setPopup("menu")} aria-label="Menu" data-menu>
          <Sign name="menu" />
        </button>
        <Order theme={theme} state={shown} choices={choices} chosen={chosen} onPick={onPick} />
      </header>

      <div className="map">
        <ZoomPan aspect={ARRAKIS.size[0] / ARRAKIS.size[1]}>
          <Board theme={theme} state={shown} choices={choices} chosen={chosen} onPick={onPick} />
        </ZoomPan>
      </div>

      <section className="side">
        <Courts theme={theme} state={shown} names={names} turn={live.result ? -1 : seat} />
        {!sel && !looking && last.length > 0 && !live.result && (
          <p className="news" data-news>
            {last.join(" ")}
          </p>
        )}
      </section>

      <footer className="foot">
        {live.result && !looking ? (
          <End theme={theme} state={live} names={names} onNew={() => onChange(null)} onBack={() => setBack(states.length - 1)} />
        ) : (
          <>
            <p className="prompt" data-prompt aria-live="polite">
              {prompt}
            </p>
            {looking ? (
              <div className="row">
                <button className="btn" onClick={() => setBack(back - 1)} disabled={back === 0}>
                  Earlier
                </button>
                <button className="btn" onClick={() => setBack(back + 1)} disabled={back === states.length - 1}>
                  Later
                </button>
                <button className="btn btn-main" onClick={() => setBack(null)}>
                  Back to the game
                </button>
              </div>
            ) : sel ? (
              // The card in hand takes the place of the hand: the map gets the room while it is tapped.
              <div className="chosen" data-chosen={sel.card}>
                <p>
                  <strong>{theme.cards[sel.card].name}.</strong> {theme.cards[sel.card].text}
                </p>
                <div className="row">
                  <button className="btn" onClick={stepBack} data-back>
                    {sel.picks.length || sel.summon ? "Back" : "Cancel"}
                  </button>
                  <button className="btn btn-main" disabled={!move} onClick={() => move && commit(move)} data-confirm>
                    Confirm
                  </button>
                </div>
              </div>
            ) : computer ? null : (
              <div className="hand" data-hand>
                {live.players[seat].hand.map((card, i) => (
                  <button key={i} className="card" onClick={() => setSel({ index: i, card, picks: [], summon: null })} data-card={card}>
                    <strong>{theme.cards[card].name}</strong>
                    <span>{theme.cards[card].text}</span>
                  </button>
                ))}
                <button className="card card-pass" onClick={pass} data-pass>
                  <strong>Pass</strong>
                  <span>{live.passes === names.length - 1 ? `Decides ${theme.regions[contested(live)!]} now.` : "Keep your cards. When all pass in a row, the next region is decided."}</span>
                </button>
              </div>
            )}
          </>
        )}
      </footer>

      {popup === "pass" && (
        <Modal title="Decide the region?" onClose={() => setPopup(null)}>
          <p>
            Everyone else has passed. If you pass too, the power struggle in {theme.regions[contested(live)!]} is decided now: {leaderText(theme, live.regions[contested(live)!].followers)}.
          </p>
          <div className="row">
            <button className="btn" onClick={() => setPopup(null)}>
              Not yet
            </button>
            <button className="btn btn-main" onClick={() => commit({ t: "pass", seat })} data-pass-yes>
              Pass
            </button>
          </div>
        </Modal>
      )}
      {popup === "struggle" && struggle?.t === "struggle" && (
        <Modal title={`Power struggle in ${theme.regions[struggle.region]}`} onClose={() => setPopup(null)}>
          <p className="tally">
            {FACTIONS.map((f) => (
              <span key={f}>
                <PieceIcon theme={theme} faction={f} size={26} /> {struggle.followers[f]}
              </span>
            ))}
          </p>
          <p>{struggleText(theme, struggle.region, struggle.result)}</p>
          <p className="note">Its followers go back to the supply. {names[live.turn]} plays next.</p>
          <div className="row">
            <button className="btn btn-main" onClick={() => setPopup(null)} data-struggle-ok>
              Go on
            </button>
          </div>
        </Modal>
      )}
      {popup === "menu" && (
        <Modal title={theme.title} onClose={() => setPopup(null)}>
          <div className="menu">
            <button className="btn" onClick={() => (setPopup(null), onRules())}>
              How to play
            </button>
            <button className="btn" onClick={() => setPopup("history")} disabled={states.length < 2}>
              History
            </button>
            <button
              className="btn"
              disabled={!saved.moves.some((m) => !saved.computers?.[m.seat])}
              onClick={takeBack}
            >
              Take back the last move
            </button>
            <button className="btn btn-danger" onClick={() => setPopup("leave")}>
              End this game
            </button>
          </div>
        </Modal>
      )}
      {popup === "leave" && (
        <Modal title="End this game?" onClose={() => setPopup(null)}>
          <p>The game is thrown away. This cannot be undone.</p>
          <div className="row">
            <button className="btn" onClick={() => setPopup(null)}>
              Play on
            </button>
            <button className="btn btn-danger" onClick={() => onChange(null)}>
              End the game
            </button>
          </div>
        </Modal>
      )}
      {popup === "history" && (
        <Modal title="History" onClose={() => setPopup(null)} wide>
          <ol className="log">
            {states.slice(1).map((s, i) => (
              <li key={i}>
                <button
                  onClick={() => {
                    setSel(null);
                    setBack(i + 1);
                    setPopup(null);
                  }}
                >
                  {s.events.map((e) => eventText(theme, names, e, s)).join(" ")}
                </button>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </div>
  );
}

/** The regions in the order of their struggles. A decided one shrinks to its disc. */
function Order({ theme, state, choices, chosen, onPick }: { theme: Theme; state: GameState; choices: Pick[]; chosen: Pick[]; onPick: (p: Pick) => void }) {
  const now = state.result ? null : contested(state);
  const here = React.useRef<HTMLLIElement>(null);
  React.useEffect(() => {
    here.current?.scrollIntoView?.({ block: "nearest", inline: "start" });
  }, [now]);
  return (
    <ol className="order" aria-label="The order of the power struggles">
      {state.order.map((r: RegionId, i) => {
        const result = state.regions[r].result;
        const pick: Pick = { k: "region", region: r };
        const open = choices.some((c) => samePick(c, pick));
        const style = result ? undefined : { background: GROUND[r].light, color: "var(--night)" };
        const cls = ["chip", result ? "chip-done" : "", r === now ? "chip-now" : "", open ? "chip-choice" : "", chosen.some((c) => samePick(c, pick)) ? "chip-chosen" : ""].join(" ");
        return (
          <li key={r} ref={r === now ? here : undefined}>
            <button className={cls} style={style} disabled={!open} onClick={() => onPick(pick)} data-order={r} aria-label={`${i + 1}: ${theme.regions[r]}${result ? `, ${result === "unstable" ? "unstable" : theme.factions[result].name}` : ""}${state.negotiated.includes(r) ? ", marked" : ""}`}>
              <b>{i + 1}</b>
              {result ? (
                <svg width="20" height="20" viewBox="-22 -22 44 44" aria-hidden="true">
                  <circle r="19" fill={result === "unstable" ? "var(--night)" : theme.factions[result].color} stroke="var(--pale)" strokeWidth="3" />
                  {result === "unstable" ? <path d="M-8 -8L8 8M8 -8L-8 8" stroke="var(--pale)" strokeWidth="4" /> : <path d={PIECE[result]} fill="var(--pale)" transform="scale(.55)" />}
                </svg>
              ) : (
                <span>{theme.regions[r]}</span>
              )}
              {!result && state.negotiated.includes(r) && <i className="mark" title="Marked: cannot be swapped again" />}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Each player's court: followers per faction, complete sets, and cards left. */
function Courts({ theme, state, names, turn }: { theme: Theme; state: GameState; names: string[]; turn: number }) {
  const teams = teamsOf(state);
  return (
    <ul className="courts" aria-label="The courts">
      {state.players.map((p, i) => (
        <li key={i} className={i === turn ? "court court-turn" : "court"} data-court={i}>
          <span className="court-name">
            {names[i]}
            {teams.length < names.length && <small> team {teams.findIndex((t) => t.includes(i)) + 1}</small>}
          </span>
          <small className="court-cards">
            {p.hand.length} {p.hand.length === 1 ? "card" : "cards"}
          </small>
          <span className="court-row">
            {FACTIONS.map((f) => (
              <span key={f} className="court-n" aria-label={`${p.court[f]} ${theme.factions[f].name}`}>
                <PieceIcon theme={theme} faction={f} /> {p.court[f]}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The end takes the place of the hand, so the map stays in view. */
function End({ theme, state, names, onNew, onBack }: { theme: Theme; state: GameState; names: string[]; onNew: () => void; onBack: () => void }) {
  const result = state.result!;
  return (
    <div className="end" data-end>
      <h2>{result.winners.map((w) => names[w]).join(" and ")} {result.winners.length > 1 ? "win" : "wins"}</h2>
      <p>{resultText(theme, names, state, result)}</p>
      <div className="row">
        <button className="btn" onClick={onBack}>
          Look back
        </button>
        <button className="btn btn-main" onClick={onNew} data-new>
          New game
        </button>
      </div>
    </div>
  );
}
