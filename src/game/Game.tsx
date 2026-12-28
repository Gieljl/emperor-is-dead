import * as React from "react";
import { chooseMove } from "./ai/ai";
import { BOARD_ASPECT, Board } from "./Board";
import { CardId, FACTIONS } from "./engine/data";
import { GameState, Move, Seat, Summon, afterEffect, applyMove, contested, summonsOf, teamsOf } from "./engine/engine";
import { Log, LookBack, loadLogOpen, storeLogOpen } from "./History";
import { Modal } from "./Modal";
import { NewVersion } from "./NewVersion";
import { Invite, Join, Lobby, TimeLeft, useOnlineGame } from "./Online";
import { OnlineEntry, findGame, inviteInAddress, nameOf, tidyInvite } from "./online";
import { PieceIcon, Sign } from "./pieces";
import { Pick, nextPicks, previewOf, waysOf } from "./play/picks";
import { storyOf } from "./play/story";
import { Rulebook } from "./Rulebook";
import { Saved, loadSaved, replay, storeSaved } from "./saved";
import { Setup } from "./Setup";
import { eventText, leaderText, promptText, resultText, struggleText } from "./text";
import { Theme } from "./themes/theme";
import { ZoomPan } from "./ZoomPan";

/** What is on screen instead of the game on this device: the online games, an invite, or one online game. */
type Online = null | { at: "lobby" } | { at: "join"; id: string; invite: string } | { at: "game"; entry: OnlineEntry };

/** An invite link was opened: the game it is for, when this device is in it already. */
const opened = (): Online => {
  const invite = inviteInAddress(location.search);
  if (!invite) return null;
  const mine = findGame(invite.id);
  return mine ? { at: "game", entry: mine } : { at: "join", ...invite };
};

/**
 * The whole game. It opens the game kept on this device, and keeps it there. The trial
 * version gives `start`, a game to open instead (null for the start screen), and keeps nothing.
 */
export function Game({ theme, start }: { theme: Theme; start?: Saved | null }) {
  const keep = start === undefined;
  const [saved, setSaved] = React.useState<Saved | null>(() => (keep ? loadSaved() : start));
  const [rules, setRules] = React.useState(false);
  const [online, setOnline] = React.useState<Online>(() => (keep ? opened() : null));
  React.useEffect(() => {
    if (keep) storeSaved(saved);
  }, [keep, saved]);
  React.useEffect(() => {
    if (keep) tidyInvite();
  }, [keep]);
  const onRules = () => setRules(true);
  const lobby = () => setOnline({ at: "lobby" });
  const open = (entry: OnlineEntry) => setOnline({ at: "game", entry });
  return (
    <>
      {online?.at === "game" ? (
        <OnlineGame key={online.entry.id} theme={theme} entry={online.entry} onLeave={lobby} onRules={onRules} />
      ) : online?.at === "join" ? (
        <Join theme={theme} id={online.id} invite={online.invite} onOpen={open} onBack={() => setOnline(null)} />
      ) : online?.at === "lobby" ? (
        <Lobby onOpen={open} onBack={() => setOnline(null)} />
      ) : saved ? (
        <Table theme={theme} saved={saved} onChange={setSaved} onRules={onRules} onOnline={lobby} />
      ) : (
        <Setup theme={theme} onStart={setSaved} onRules={onRules} onOnline={lobby} onOpen={open} />
      )}
      {rules && <Rulebook theme={theme} onClose={() => setRules(false)} />}
      <NewVersion />
    </>
  );
}

/** How long the computer waits before it moves, so that its move can be followed. */
export const pace = { think: 900, settle: 1100 };

/** The card in hand and what was tapped for it so far. */
interface Sel {
  /** Which card of the hand: a player has two Assembles. */
  index: number;
  card: CardId;
  picks: Pick[];
  summon: Summon | null;
}

/** "settle": a power struggle is being shown on the map, and its popup comes after it. */
type Popup = null | "menu" | "pass" | "settle" | "struggle" | "leave" | "resign";

/** A game played through the server: this device plays one seat, and its moves go there. */
interface OnlineSeat {
  seat: Seat;
  /** A move is on its way. */
  busy: boolean;
  /** This player passes until someone plays a card or a region is decided. */
  standing: boolean;
  deadline: number | null;
  /** The game ended outside its rules: someone resigned or ran out of time. */
  ended: null | { by: "resign" | "timeout"; seat: Seat; winners: Seat[] };
  /** What is wrong with the connection or the last move, to say on screen. */
  trouble: string | null;
  send: (move: Move) => void;
  setStanding: (on: boolean) => void;
  resign: () => void;
  leave: () => void;
}

/** An online game: the invite while it waits for a friend, then the table. */
function OnlineGame({ theme, entry, onLeave, onRules }: { theme: Theme; entry: OnlineEntry; onLeave: () => void; onRules: () => void }) {
  const game = useOnlineGame(entry);
  const view = game.view;
  const saved = React.useMemo<Saved | null>(() => view && { v: 1, names: view.names.map((_, i) => nameOf(view.names, i)), seed: view.seed, moves: view.moves }, [view]);
  if (game.gone)
    return (
      <main className="setup" data-gone>
        <h1>This game is gone</h1>
        <p>{game.gone}</p>
        <button className="btn btn-main" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  if (!view || !saved)
    return (
      <main className="setup" data-loading>
        <p className="note">{game.trouble ?? "Fetching the game."}</p>
        <button className="btn" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  if (view.status === "waiting") return <Invite entry={entry} onBack={onLeave} onGone={onLeave} />;
  const ended = view.result && view.result.by !== "game" ? { by: view.result.by, seat: view.result.seat!, winners: view.result.winners } : null;
  const seat: OnlineSeat = { seat: view.seat, busy: game.busy, standing: view.standing, deadline: view.deadline, ended, trouble: game.trouble, send: game.move, setStanding: game.standing, resign: game.resign, leave: onLeave };
  return <Table theme={theme} saved={saved} onChange={() => undefined} onRules={onRules} online={seat} />;
}

function Table({ theme, saved, onChange, onRules, onOnline, online }: { theme: Theme; saved: Saved; onChange: (s: Saved | null) => void; onRules: () => void; onOnline?: () => void; online?: OnlineSeat }) {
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
  /** Online the game can end outside its rules, and only one seat is played here. */
  const over = !!live.result || !!online?.ended;
  const mine = !online || online.seat === seat;
  const ways = React.useMemo(() => (sel ? waysOf(live, seat, sel.card) : []), [live, seat, sel?.card]);
  const step = sel ? nextPicks(ways, sel.picks) : null;
  const effect = step?.done ?? null;
  const after = effect ? afterEffect(live, effect) : null;
  const summons = after ? summonsOf(after) : [];
  const move: Move | null = sel && effect && (sel.summon || !summons.length) ? { t: "play", seat, card: sel.card, effect, summon: sel.summon } : null;
    const shown: GameState = looking ? states[back] : move ? applyMove(live, move) : (after ?? (sel ? previewOf(live, sel.card, sel.picks) : live));

  /** A region was decided: the map shows it first, unless the player wants no movement. */
  const showStruggle = () => {
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPopup(pace.settle > 0 && !still ? "settle" : "struggle");
  };
  const commit = (m: Move) => {
    if (online) {
      setSel(null);
      setPopup(null);
      return online.send(m);
    }
    const next = applyMove(live, m);
    onChange({ ...saved, moves: [...saved.moves, m] });
    setSel(null);
    if (next.events.some((e) => e.t === "struggle") && !next.result) showStruggle();
    else setPopup(null);
  };
  // Online, moves arrive from the server: a region that was decided meanwhile is shown as on one device.
  // Before the screen is drawn, so that the hand is not there for a moment first.
  const seen = React.useRef(states.length);
  React.useLayoutEffect(() => {
    if (!online || states.length === seen.current) return;
    seen.current = states.length;
    setSel(null);
    if (live.events.some((e) => e.t === "struggle") && !over) showStruggle();
  }, [states.length]);
  // The map shows the struggle first: the disc falls and the followers leave. Then the popup tells how it went.
  React.useEffect(() => {
    if (popup !== "settle") return;
    const timer = setTimeout(() => setPopup((p) => (p === "settle" ? "struggle" : p)), pace.settle);
    return () => clearTimeout(timer);
  }, [popup]);
  // The computer moves when it is its turn and nothing else asks for attention.
  const computer = over ? null : (saved.computers?.[seat] ?? null);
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
  const me = online ? online.seat : person(seat) ? seat : ([...saved.moves].reverse().find((m) => person(m.seat))?.seat ?? Math.max(0, names.findIndex((_, i) => person(i))));
  const pass = () => (live.passes === names.length - 1 ? setPopup("pass") : commit({ t: "pass", seat }));
  const stepBack = () => sel && setSel(sel.summon ? { ...sel, summon: null } : sel.picks.length ? { ...sel, picks: sel.picks.slice(0, -1) } : null);
  const onPick = (p: Pick) => {
    if (!sel || looking) return;
    if (!effect) setSel({ ...sel, picks: [...sel.picks, p] });
    else if (p.k === "piece") setSel({ ...sel, summon: { region: p.region, faction: p.faction } });
  };

  const choices: Pick[] = looking || !sel || move ? [] : effect ? summons.map((s) => ({ k: "piece", ...s })) : step!.choices;
  const chosen: Pick[] = sel && !effect ? sel.picks : [];
  const struggle = live.events.find((e) => e.t === "struggle");
  /** The map is showing a power struggle: nothing is asked until it has. */
  const settling = popup === "settle";
  const prompt = looking
    ? `Looking back: ${back === 0 ? "the start of the game" : `move ${back} of ${states.length - 1}`}.`
    : settling && struggle?.t === "struggle"
      ? struggleText(theme, struggle.region, struggle.result)
    : over
      ? ""
      : !sel
        ? computer
          ? `${names[seat]} is thinking.`
          : !mine
            ? online.standing
              ? `You pass until ${names[seat]} plays a card.`
              : `Waiting for ${names[seat]}.`
          : live.players[seat].hand.length
            ? `${online ? "Your turn" : names[seat]}: play a card or pass.`
          : `${names[seat]} has no cards left, and passes.`
        : move
          ? `${theme.cards[sel.card].name}${sel.summon ? `, and ${names[seat]} summons the ${theme.factions[sel.summon.faction].name} follower from ${theme.regions[sel.summon.region]}` : ""}. Confirm?`
          : effect
            ? `${effect.t === "none" ? `${theme.cards[sel.card].name} has no effect now. ` : ""}Choose a follower to summon to your court.`
            : promptText(theme, live, sel.card, sel.picks, step!.choices);

  const last = live.events.filter((e) => e.t !== "end").map((e) => eventText(theme, names, e, live));

  return (
    <div className="table" data-turn={seat} data-over={live.result ? "" : undefined} data-looking={looking ? "" : undefined} data-log-open={logOpen ? "" : undefined}>
      <header className="bar">
        <button className="btn btn-icon" onClick={() => setPopup("menu")} aria-label="Menu" data-menu>
          <Sign name="menu" />
        </button>
        {/* The others sit across the table: their courts are above the map, and their pieces come from there. */}
        <Courts theme={theme} state={shown} names={names} seats={names.map((_, i) => i).filter((i) => i !== me)} turn={over ? -1 : seat} deadline={online?.deadline} />
      </header>

      <div className="map">
        <ZoomPan aspect={BOARD_ASPECT}>
          <Board theme={theme} state={shown} choices={choices} chosen={chosen} onPick={onPick} seat={sel || looking ? seat : (saved.moves.at(-1)?.seat ?? seat)} />
        </ZoomPan>
      </div>

      <section className="side">
        <Courts theme={theme} state={shown} names={names} seats={[me]} turn={over ? -1 : seat} you={online?.seat} deadline={online?.deadline} />
        {!sel && !looking && last.length > 0 && !over && (
          <p className="news" data-news>
            {last.join(" ")}
          </p>
        )}
        {looking && <Log theme={theme} names={names} story={story} at={back} onGo={setBack} last={live} />}
      </section>

      <footer className="foot">
        {online?.trouble && (
          <p className="trouble" role="alert" data-trouble>
            {online.trouble}
          </p>
        )}
        {over && !looking ? (
          <End theme={theme} state={live} names={names} ended={online?.ended ?? null} again={online ? "Back to your games" : "New game"} onNew={online ? online.leave : () => onChange(null)} onBack={lookBack} />
        ) : (
          <>
            <div className="turn">
              <p className="prompt" data-prompt aria-live="polite">
                {prompt}
              </p>
              {!looking && !sel && !computer && !settling && mine && (
                <button className="btn" onClick={pass} disabled={online?.busy} data-pass>
                  Pass
                </button>
              )}
              {!looking && !sel && !settling && online && mine && live.passes < names.length - 1 && (
                <button className="btn" onClick={() => online.setStanding(true)} disabled={online.busy} title="Pass now and on every turn, until someone plays a card or the region is decided" data-pass-on>
                  Keep passing
                </button>
              )}
              {!looking && online && !mine && (
                <button className="btn" disabled={online.busy} onClick={() => online.setStanding(!online.standing)} data-standing>
                  {online.standing ? "Stop passing" : "Keep passing"}
                </button>
              )}
            </div>
            {looking ? (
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
            ) : computer || settling || !mine ? null : (
              <div className="hand" data-hand aria-busy={online?.busy || undefined}>
                {live.players[seat].hand.map((card, i) => (
                  <button key={i} className="card" onClick={() => setSel({ index: i, card, picks: [], summon: null })} data-card={card}>
                    <strong>{theme.cards[card].name}</strong>
                    <span>{theme.cards[card].text}</span>
                  </button>
                ))}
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
            <button className="btn" onClick={lookBack} disabled={states.length < 2}>
              History
            </button>
            {!online && (
              <button
                className="btn"
                disabled={!saved.moves.some((m) => !saved.computers?.[m.seat])}
                onClick={takeBack}
              >
                Take back the last move
              </button>
            )}
            {onOnline && (
              <button className="btn" onClick={onOnline} data-online>
                Play online
              </button>
            )}
            {online && (
              <button className="btn" onClick={online.leave} data-leave>
                Back to your games
              </button>
            )}
            {online ? (
              !over && (
                <button className="btn btn-danger" onClick={() => setPopup("resign")} data-resign>
                  Resign
                </button>
              )
            ) : (
              <button className="btn btn-danger" onClick={() => setPopup("leave")}>
                End this game
              </button>
            )}
          </div>
        </Modal>
      )}
      {popup === "resign" && online && (
        <Modal title="Resign?" onClose={() => setPopup(null)}>
          <p>You give up the game, and {names.filter((_, i) => i !== online.seat).join(" and ")} {names.length > 2 ? "win" : "wins"}. This cannot be undone.</p>
          <div className="row">
            <button className="btn" onClick={() => setPopup(null)}>
              Play on
            </button>
            <button className="btn btn-danger" onClick={() => (setPopup(null), online.resign())} data-resign-yes>
              Resign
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
function Courts({ theme, state, names, seats, turn, you, deadline }: { theme: Theme; state: GameState; names: string[]; seats: number[]; turn: number; you?: Seat; deadline?: number | null }) {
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
            {i === you && <small> you</small>}
            {passed(i) && <span className="sr"> passed</span>}
            {teams.length < names.length && <small> team {teams.findIndex((t) => t.includes(i)) + 1}</small>}
          </span>
          <small className="court-cards">
            {i === turn && deadline ? <TimeLeft until={deadline} /> : `${p.hand.length} ${p.hand.length === 1 ? "card" : "cards"}`}
          </small>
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
function End({ theme, state, names, ended, again, onNew, onBack }: { theme: Theme; state: GameState; names: string[]; ended: OnlineSeat["ended"]; again: string; onNew: () => void; onBack: () => void }) {
  const winners = ended?.winners ?? state.result!.winners;
  return (
    <div className="end" data-end>
      <h2>{winners.map((w) => names[w]).join(" and ")} {winners.length > 1 ? "win" : "wins"}</h2>
      <p>{ended ? `${names[ended.seat]} ${ended.by === "resign" ? "resigned" : "ran out of time"}.` : resultText(theme, names, state, state.result!)}</p>
      <div className="row">
        <button className="btn" onClick={onBack}>
          Look back
        </button>
        <button className="btn btn-main" onClick={onNew} data-new>
          {again}
        </button>
      </div>
    </div>
  );
}
