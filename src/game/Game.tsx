import * as React from "react";
import { chooseMove } from "./ai/ai";
import { BOARD_ASPECT, Board } from "./Board";
import { CardFace, From, Pile, RisenCard, Tray } from "./Cards";
import { CardId, FACTIONS, Faction } from "./engine/data";
import { GameState, Move, Summon, afterEffect, applyMove, contested, summonsOf, teamsOf } from "./engine/engine";
import { Log, LookBack, loadLogOpen, storeLogOpen } from "./History";
import { Modal } from "./Modal";
import { NewVersion } from "./NewVersion";
import { News } from "./News";
import { PieceIcon, Sign, Woods } from "./pieces";
import { Pick, nextPicks, onCard, placedBy, previewOf, putTogether, waysOf } from "./play/picks";
import { storyOf } from "./play/story";
import { Rulebook } from "./Rulebook";
import { Saved, loadSaved, replay, storeSaved } from "./saved";
import { Setup } from "./Setup";
import { leaderText, promptText, resultText, struggleText } from "./text";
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
      <Woods theme={theme} />
      {saved ? <Table theme={theme} saved={saved} onChange={setSaved} onRules={() => setRules(true)} /> : <Setup theme={theme} onStart={setSaved} onRules={() => setRules(true)} />}
      {rules && <Rulebook theme={theme} onClose={() => setRules(false)} />}
      <NewVersion />
    </>
  );
}

/** A follower from the supply is put into a region: on the map that is a tap on the region. */
const onMap = (p: Pick): Pick => (p.k === "put" ? { k: "region", region: p.region } : p);

/** How long the computer waits before it moves, so that its move can be followed. */
export const pace = { think: 900, settle: 1100 };

/** The card in hand and what was tapped for it so far. */
interface Sel {
  /** Which card of the hand: a player has two Assembles. */
  index: number;
  card: CardId;
  picks: Pick[];
  summon: Summon | null;
  /** The follower on the card that was taken up, to go to the map next. */
  held?: Faction;
  /** The last tap was Back: what it put down goes back where it came from. */
  undone?: boolean;
}

/** "settle": a power struggle is being shown on the map, and its popup comes after it. */
type Popup = null | "menu" | "pass" | "settle" | "struggle" | "leave";

function Table({ theme, saved, onChange, onRules }: { theme: Theme; saved: Saved; onChange: (s: Saved | null) => void; onRules: () => void }) {
  const states = React.useMemo(() => replay(saved), [saved]);
  const live = states.at(-1)!;
  const names = saved.names;
  const [sel, setSel] = React.useState<Sel | null>(null);
  /** Looking back: the number of the position on screen. */
  const [back, setBack] = React.useState<number | null>(null);
  const [popup, setPopup] = React.useState<Popup>(null);
  const story = React.useMemo(() => storyOf(states), [states]);
  const [logOpen, setLogOpen] = React.useState(loadLogOpen);
  /** History: the map shows a moment of the game, the last one first. */
  const lookBack = () => {
    setSel(null);
    setPopup(null);
    setBack(states.length - 1);
  };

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
    const struggle = next.events.some((e) => e.t === "struggle") && !next.result;
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPopup(!struggle ? null : pace.settle > 0 && !still ? "settle" : "struggle");
  };
  // The map shows the struggle first: the disc falls and the followers leave. Then the popup tells how it went.
  React.useEffect(() => {
    if (popup !== "settle") return;
    const timer = setTimeout(() => setPopup((p) => (p === "settle" ? "struggle" : p)), pace.settle);
    return () => clearTimeout(timer);
  }, [popup]);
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
  // Who sits at this side of the table: the person to move, or the last person who moved.
  const person = (i: number) => !saved.computers?.[i];
  const me = person(seat) ? seat : ([...saved.moves].reverse().find((m) => person(m.seat))?.seat ?? Math.max(0, names.findIndex((_, i) => person(i))));
  // The followers a card places lie on it. One is taken up, the first unless another was tapped, and goes to the region tapped next.
  const places = !!sel && ways.some((w) => w.picks.some((p) => p.k === "put"));
  const lying = sel && places ? onCard(live, sel.card, sel.picks) : [];
  const held = !effect && lying.length ? (sel!.held && lying.includes(sel!.held) ? sel!.held : lying[0]) : undefined;
  /** The move whose news was tapped away. */
  const [read, setRead] = React.useState(-1);
  /** Where the card lay in the hand, for its way up. */
  const from = React.useRef<From>(null);
  const pass = () => (live.passes === names.length - 1 ? setPopup("pass") : commit({ t: "pass", seat }));
  /** The card on its way back into the hand: it is seen going, and its place in the hand waits for it. */
  const [leaving, setLeaving] = React.useState<{ index: number; card: CardId } | null>(null);
  const putBack = () => sel && (setLeaving({ index: sel.index, card: sel.card }), setSel(null));
  const stepBack = () => sel && (sel.summon ? setSel({ ...sel, summon: null, undone: true }) : sel.picks.length ? setSel({ ...sel, picks: sel.picks.slice(0, -1), held: undefined, undone: true }) : putBack());
  // A card that was only taken up goes back with a tap beside it too. A tap that brings a region near to
  // choose a follower in, one in that region (data-held) or one that puts it back (data-away) is not one. Once something is chosen on it, a tap
  // that misses does nothing: Back takes the steps back.
  const bare = !!sel && !looking && !popup && !sel.picks.length && !sel.summon;
  const putBackRef = React.useRef(putBack);
  putBackRef.current = putBack;
  React.useEffect(() => {
    if (!bare) return;
    const beside = (e: MouseEvent) => {
      const on = e.target instanceof Element ? e.target : null;
      if (on && !on.closest("button, a, [role=button], [data-near], [data-held], [data-away], .risen, .orders, .popup")) putBackRef.current();
    };
    // The tap that took the card up was on a button, the card in the hand, so it does not count here.
    document.addEventListener("click", beside);
    return () => document.removeEventListener("click", beside);
  }, [bare]);
  const onPick = (p: Pick) => {
    if (!sel || looking) return;
    if (!effect) setSel({ ...sel, picks: [...sel.picks, held && p.k === "region" ? { k: "put", region: p.region, faction: held } : p], held: undefined, undone: false });
    else if (p.k === "piece") setSel({ ...sel, summon: { region: p.region, faction: p.faction }, undone: false });
  };

  const choices: Pick[] = looking || !sel || move ? [] : effect ? summons.map((s) => ({ k: "piece", ...s })) : step!.choices.filter((c) => c.k !== "put" || c.faction === held).map(onMap);
  const chosen: Pick[] = sel && !effect ? sel.picks.map(onMap) : [];
  const struggle = live.events.find((e) => e.t === "struggle");
  /** The map is showing a power struggle: nothing is asked until it has. */
  const settling = popup === "settle";
  const prompt = looking
    ? `Looking back: ${back === 0 ? "the start of the game" : `move ${back} of ${states.length - 1}`}.`
    : settling && struggle?.t === "struggle"
      ? struggleText(theme, struggle.region, struggle.result)
    : live.result
      ? ""
      : !sel
        ? computer
          ? `${names[seat]} is thinking.`
          : live.players[seat].hand.length
            ? `${names[seat]}: play a card or pass.`
          : `${names[seat]} has no cards left, and passes.`
        : move
          ? `${theme.cards[sel.card].name}${sel.summon ? `, and summon the ${theme.factions[sel.summon.faction].name} from ${theme.regions[sel.summon.region]}` : ""}. Confirm?`
          : effect
            ? `${effect.t === "none" ? `${theme.cards[sel.card].name} has no effect now. ` : ""}Choose a follower to summon to your court.`
            : promptText(theme, live, sel.card, sel.picks, step!.choices, held);

  const last = live.events.filter((e) => e.t !== "end");
  /** The card that is out of the hand: taken up, or on its way back. */
  const up = looking || live.result ? null : (sel ?? leaving);

  return (
    <div className="table" data-turn={seat} data-over={live.result ? "" : undefined} data-looking={looking ? "" : undefined} data-log-open={logOpen ? "" : undefined} data-card-up={sel && !looking ? "" : undefined}>
      <header className="bar">
        <button className="btn btn-icon" onClick={() => setPopup("menu")} aria-label="Menu" data-menu>
          <Sign name="menu" />
        </button>
        {/* The others sit across the table: their courts are above the map, and their pieces come from there. */}
        <Courts theme={theme} state={shown} names={names} seats={names.map((_, i) => i).filter((i) => i !== me)} turn={live.result ? -1 : seat} />
      </header>

      <div className="map">
        <ZoomPan aspect={BOARD_ASPECT}>
          <Board theme={theme} state={shown} choices={choices} chosen={chosen} onPick={onPick} seat={sel || looking ? seat : (saved.moves.at(-1)?.seat ?? seat)} back={sel?.undone}
          />
        </ZoomPan>
        {/* The supply is no place on the map: it stands in the corner of its view, a piece and a number for each faction, as large however the map is zoomed. */}
        <p className="supply" aria-label="The supply" data-supply-tray>
          <small>Supply</small>
          {FACTIONS.map((f) => {
            // The followers that lie on the card in hand have left the supply.
            const n = shown.supply[f] - (lying.includes(f) ? putTogether(live, sel!.card, f) : 0);
            return (
              <span key={f} role="img" aria-label={`${n} ${theme.factions[f].name}`} data-supply={f} data-n={n} data-supply-from={f}>
                <PieceIcon theme={theme} faction={f} />
                {n}
              </span>
            );
          })}
        </p>
        {!sel && !looking && last.length > 0 && !live.result && read !== saved.moves.length && (
          // What the last move did lies over the head of the map, which keeps its size from turn to turn. A tap puts it away.
          <button className="news" onClick={() => setRead(saved.moves.length)} data-news>
            <News theme={theme} names={names} events={last} />
          </button>
        )}
      </div>

      <footer className="foot">
        {live.result && !looking ? (
          <End theme={theme} state={live} names={names} onNew={() => onChange(null)} onBack={lookBack} />
        ) : looking ? (
          <>
            <div className="turn">
              <p className="prompt" data-prompt aria-live="polite">
                {prompt}
              </p>
            </div>
            <LookBack
              theme={theme}
              names={names}
              story={story}
              at={back}
              onGo={setBack}
              logOpen={logOpen}
              onLog={(open) => (setLogOpen(open), storeLogOpen(open))}
              onLeave={() => setBack(null)}
            />
          </>
        ) : (
          // The hand stays where it is. A card taken up rises out of its place in it, over the foot of the map,
          // with beside it what is asked, Back and Confirm; the rest of the hand makes way and comes back with it.
          <div className={up ? "play play-card" : "play"}>
            <div className="turn" data-away={sel ? "" : undefined}>
              <p className="prompt" data-prompt={sel ? undefined : ""} aria-live="polite">
                {sel ? "" : prompt}
              </p>
              {!computer && !settling && !sel && (
                <button className="btn" onClick={pass} data-pass>
                  Pass
                </button>
              )}
            </div>
            {/* While the computer thinks, the hand of the person at this side of the table stays in view. */}
            <div className="hand" data-hand={sel ? undefined : ""} data-away={sel ? "" : undefined} data-n={live.players[computer ? me : seat].hand.length} {...(sel ? { inert: "" } : {})}>
              {live.players[computer ? me : seat].hand.map((card, i) => (
                <span key={i} className="hand-place" data-out={up?.index === i ? "" : undefined}>
                  <button
                    className="card"
                    disabled={!!computer || settling}
                    aria-label={`${theme.cards[card].name}. ${theme.cards[card].text}`}
                    onClick={(e) => {
                      const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
                      from.current = { left, top, width, height };
                      setLeaving(null);
                      setSel({ index: i, card, picks: [], summon: null });
                    }}
                    data-card={sel ? undefined : card}
                  >
                    <CardFace theme={theme} card={card} />
                  </button>
                </span>
              ))}
            </div>
            {up && (
              <RisenCard key={up.index} theme={theme} card={up.card} from={from.current} leaving={!sel} onGone={() => setLeaving(null)}>
                {sel && places && (
                  <Tray
                    theme={theme}
                    factions={placedBy(live, sel.card).map((faction) => ({ faction, n: putTogether(live, sel.card, faction) }))}
                    lying={lying}
                    held={held}
                    onHold={(f) => setSel({ ...sel, held: f })}
                  />
                )}
              </RisenCard>
            )}
            {sel && (
              <div className="orders">
                <p className="prompt" data-prompt aria-live="polite">
                  {prompt}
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
            )}
          </div>
        )}
      </footer>

      <section className="side">
        <div className="mine">
          <Courts theme={theme} state={shown} names={names} seats={[me]} turn={live.result ? -1 : seat} />
        </div>
        {looking && <Log theme={theme} names={names} story={story} at={back} onGo={setBack} last={live} />}
      </section>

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
            <button className="btn" onClick={lookBack} disabled={states.length < 2}>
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
    </div>
  );
}

/** Each player's court: followers per faction, complete sets, and cards left. */
function Courts({ theme, state, names, seats, turn }: { theme: Theme; state: GameState; names: string[]; seats: number[]; turn: number }) {
  const teams = teamsOf(state);
  // Who passed since the last card: the seats before the one to move.
  const n = state.players.length;
  const passed = (i: number) => !state.result && Array.from({ length: state.passes }, (_, k) => (((state.turn - 1 - k) % n) + n) % n).includes(i);
  const begun = React.useRef(false);
  React.useEffect(() => void (begun.current = true), []);
  return (
    <ul className="courts" aria-label="The courts">
      {seats.map((i) => [i, state.players[i]] as const).map(([i, p]) => (
        <li key={i} className={`court${i === turn ? " court-turn" : ""}${passed(i) ? " court-passed" : ""}`} data-court={i} data-passed={passed(i) ? "" : undefined}>
          <span className="court-name">
            {names[i]}
            {passed(i) && <span className="sr"> passed</span>}
            {teams.length < names.length && <small> team {teams.findIndex((t) => t.includes(i)) + 1}</small>}
          </span>
          <small className="court-cards">
            {p.hand.length} {p.hand.length === 1 ? "card" : "cards"}
          </small>
          <Pile theme={theme} played={p.played} />
          <span className="court-row">
            {FACTIONS.map((f) => (
              <span key={f} className="court-n" aria-label={`${p.court[f]} ${theme.factions[f].name}`}>
                <PieceIcon theme={theme} faction={f} /> <Arrived key={p.court[f]} n={p.court[f]} moving={begun.current} />
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A number of followers in a court. One that has just changed shows it when the follower arrives. */
function Arrived({ n, moving }: { n: number; moving: boolean }) {
  const [fresh] = React.useState(moving);
  return <span className={fresh ? "court-new" : undefined}>{n}</span>;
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
