import * as React from "react";
import { chooseMove } from "./ai/ai";
import { BOARD_ASPECT, Board, tempo } from "./Board";
import { isStandalone } from "./device";
import { CardFace, From, Pile, RisenCard, Tray } from "./Cards";
import { CardId, FACTIONS, Faction } from "./engine/data";
import { GameState, Move, Seat, Summon, afterEffect, applyMove, contested, summonsOf, teamsOf } from "./engine/engine";
import { Log, LookBack, View, loadView, storeView } from "./History";
import { Modal } from "./Modal";
import { NewVersion } from "./NewVersion";
import { AddToHome } from "./AddToHome";
import { Camp, CampTab, deviceGame } from "./Camp";
import { Home } from "./Home";
import { Chat, Handover, Invite, Join, TimeLeft, listed, useOnlineGame } from "./Online";
import { MatchView, OnlineEntry, findGame, listGames, gameInAddress, inviteInAddress, lastChat, nameOf, playerName, seatInAddress, takeSeat, tidyInvite } from "./online";
import { News } from "./News";
import { PieceIcon, Sign, Woods } from "./pieces";
import { Pick, nextPicks, onCard, placedBy, previewOf, putTogether, samePick, waysOf } from "./play/picks";
import { perAction, storyOf } from "./play/story";
import { Chapter, Rulebook } from "./Rulebook";
import { Settings } from "./Settings";
import { Saved, loadSaved, replay, storeSaved } from "./saved";
import { still } from "./settings";
import { WhatsNew } from "./WhatsNew";
import { Release, latestReleases, markNewsSeen, newsOnOpening } from "./whatsNew";
import { leaderText, promptText, resultText, struggleText } from "./text";
import { Theme } from "./themes/theme";
import { useTheme } from "./themes/themes";
import { Guide } from "./tutorial/Guide";
import { LESSONS, LESSON_IDS, LessonId, afterMove, goToStep, lessonOf, lessonsDone, markDone, playOn, startLesson, stepBefore, tapOf, wordsOf } from "./tutorial/lessons";
import { Spotlight } from "./tutorial/Spotlight";
import { ZoomPan } from "./ZoomPan";

/** What is on screen instead of the game on this device: an invite, a seat to take over, or one online game. */
type Online = null | { at: "join"; id: string; invite: string } | { at: "take"; id: string; key: string } | { at: "game"; entry: OnlineEntry };

/**
 * The address this page was opened with can name a game: a seat to take over
 * from another device, the game of a notification, or an invite (the game it
 * is for, when this device is in it already).
 */
const opened = (): Online => {
  const seat = seatInAddress(location.search);
  if (seat) return { at: "take", ...seat };
  const told = findGame(gameInAddress(location.search) ?? "");
  if (told) return { at: "game", entry: told };
  const invite = inviteInAddress(location.search);
  if (!invite) return null;
  const mine = findGame(invite.id);
  return mine ? { at: "game", entry: mine } : { at: "join", ...invite };
};

/** Where the player is: the homepage, the start of every game, or the game on this device. */
type Screen = "home" | "camp" | "table";
/** A page that is loaded again in the middle of a game opens in that game: this tab remembers it. */
const AT_KEY = "emperor:at";
const wasAt = (): string | null => {
  try {
    return sessionStorage.getItem(AT_KEY);
  } catch {
    return null;
  }
};
const noteAt = (screen: Screen) => {
  try {
    sessionStorage.setItem(AT_KEY, screen);
  } catch {
    /* no storage: the page opens at its start */
  }
};

/** What the trial version opens instead of the homepage. */
export interface Opening {
  screen?: Screen;
  tab?: CampTab;
  popup?: "rules" | "settings";
  chapter?: Chapter;
}

/**
 * The whole game: the homepage, the start of every game, and the table. A game on this device is kept there.
 * The trial version gives `start`, a game to open instead (null for none), and keeps nothing.
 */
export function Game({ start, opening }: { start?: Saved | null; opening?: Opening }) {
  const theme = useTheme();
  React.useEffect(() => {
    document.title = theme.title;
  }, [theme]);
  const keep = start === undefined;
  const [saved, setSaved] = React.useState<Saved | null>(() => (keep ? loadSaved() : start));
  const [popup, setPopup] = React.useState<null | "rules" | "settings" | "install" | "lessons">(opening?.popup ?? null);
  const [online, setOnline] = React.useState<Online>(() => (keep ? opened() : null));
  // The app on the Home Screen opens where games start; the site opens on its homepage.
  const [screen, setScreen] = React.useState<Screen>(() => opening?.screen ?? (!keep ? (saved ? "table" : "home") : saved && wasAt() === "table" ? "table" : wasAt() === "camp" || isStandalone() ? "camp" : "home"));
  const [tab, setTab] = React.useState<CampTab | null>(opening?.tab ?? null);
  React.useEffect(() => {
    if (keep) storeSaved(saved);
  }, [keep, saved]);
  React.useEffect(() => {
    if (keep) noteAt(screen);
  }, [keep, screen]);
  React.useEffect(() => {
    if (keep) tidyInvite();
  }, [keep]);
  /** What's new: what this device has not seen, once at the opening, unless the page was opened for a game online. */
  const [news, setNews] = React.useState<Release[]>(() => (keep && !opening?.popup ? newsOnOpening(online !== null) : []));
  React.useEffect(() => {
    if (news.length) markNewsSeen();
  }, [news]);
  const onRules = () => setPopup("rules");
  const onSettings = () => setPopup("settings");
  const onLessons = () => setPopup("lessons");
  /** A lesson is a game on this device: it starts on the table at once. */
  const learn = (id: LessonId) => (setPopup(null), setOnline(null), setSaved(startLesson(id, playerName() || "Player 1")), setScreen("table"));
  const camp = (to: CampTab | null = null) => (setTab(to), setOnline(null), setScreen("camp"));
  const open = (entry: OnlineEntry) => setOnline({ at: "game", entry });
  /** What goes on, for the homepage: the game on this device, or the online games. */
  const games = keep ? listGames().filter((g) => !g.gone && g.status !== "over") : [];
  const kept = saved ? deviceGame(theme, saved) : null;
  const going = kept && !kept.over ? `${kept.title}. ${kept.standing}` : games.length ? `${games.length} ${games.length > 1 ? "games" : "game"} online` : null;
  return (
    <>
      <Woods theme={theme} />
      {online?.at === "game" ? (
        <OnlineGame key={online.entry.id} theme={theme} entry={online.entry} onLeave={() => camp("games")} onOpen={open} onRules={onRules} onSettings={onSettings} />
      ) : online?.at === "take" ? (
        <Take id={online.id} seatKey={online.key} onOpen={open} onBack={() => camp()} />
      ) : online?.at === "join" ? (
        <Join theme={theme} id={online.id} invite={online.invite} onOpen={open} onBack={() => camp()} />
      ) : screen === "table" && saved ? (
        <Table theme={theme} saved={saved} onChange={(next) => (setSaved(next), next || camp("device"))} onRules={onRules} onSettings={onSettings} onCamp={() => camp("games")} />
      ) : screen === "home" ? (
        <Home theme={theme} going={going} onPlay={() => camp()} onContinue={() => (kept && !kept.over ? setScreen("table") : camp("games"))} onLearn={lessonsDone().length ? null : () => learn("first")} onLessons={onLessons} onRules={onRules} onSettings={onSettings} onInstall={() => setPopup("install")} />
      ) : (
        <Camp
          key={tab}
          theme={theme}
          saved={saved}
          first={tab}
          onResume={() => setScreen("table")}
          onStart={(game) => (setSaved(game), setScreen("table"))}
          onOpen={open}
          onJoin={(id, invite) => setOnline(findGame(id) ? { at: "game", entry: findGame(id)! } : { at: "join", id, invite })}
          onLessons={onLessons}
          onRules={onRules}
          onSettings={onSettings}
          onHome={() => setScreen("home")}
        />
      )}
      {popup === "rules" && <Rulebook theme={theme} first={opening?.chapter} onClose={() => setPopup(null)} />}
      {popup === "settings" && <Settings onInstall={() => setPopup("install")} onNews={() => (setPopup(null), setNews(latestReleases()))} onClose={() => setPopup(null)} />}
      {popup === "lessons" && (
        <Modal title="Tutorial" onClose={() => setPopup(null)}>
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
          {kept && !kept.over && !saved?.tutorial && <p className="note">A lesson replaces your game in progress on this device.</p>}
        </Modal>
      )}
      {popup === "install" && (
        <Modal title="Add to Home Screen" onClose={() => setPopup(null)} wide>
          <AddToHome theme={theme} />
        </Modal>
      )}
      {news.length > 0 && !popup && <WhatsNew news={news} onClose={() => setNews([])} />}
      <NewVersion />
    </>
  );
}

/** A follower from the supply is put into a region: on the map that is a tap on the region. */
const onMap = (p: Pick): Pick => (p.k === "put" ? { k: "region", region: p.region } : p);

/** The times of a follower's flight, as in tokens.css (--flight, --summon). */
const [FLIGHT, SUMMON] = [650, 1100];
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
  /** Per seat: left a game that goes on without them. */
  left: MatchView["left"];
  /** Lines in the chat that were not read on this device. */
  unread: boolean;
  chat: () => void;
  handover: () => void;
  /** After the game: ask for a rematch, or join the one someone asked for. */
  rematch: { text: string; go: () => void };
}

/** A link from another device was opened: this device takes the seat over. */
function Take({ id, seatKey, onOpen, onBack }: { id: string; seatKey: string; onOpen: (entry: OnlineEntry) => void; onBack: () => void }) {
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let on = true;
    takeSeat(id, seatKey).then(
      (entry) => on && onOpen(entry),
      (e) => on && setError(e instanceof Error ? e.message : "Something went wrong."),
    );
    return () => void (on = false);
  }, [id, seatKey]);
  return (
    <main className="page" data-take>
      <p className={error ? "trouble" : "note"} role={error ? "alert" : undefined}>
        {error ?? "Fetching the game."}
      </p>
      <button className="btn" onClick={onBack}>
        Back
      </button>
    </main>
  );
}

/** An online game: the invite while it waits for a friend, then the table. */
function OnlineGame({ theme, entry, onLeave, onOpen, onRules, onSettings }: { theme: Theme; entry: OnlineEntry; onLeave: () => void; onOpen: (entry: OnlineEntry) => void; onRules: () => void; onSettings: () => void }) {
  const game = useOnlineGame(entry);
  const [panel, setPanel] = React.useState<null | "chat" | "handover">(null);
  const [seen, setSeen] = React.useState(() => findGame(entry.id)?.chatSeen ?? 0);
  const view = game.view;
  const saved = React.useMemo<Saved | null>(() => view && { v: 1, names: view.names.map((_, i) => nameOf(view.names, i)), seed: view.seed, moves: view.moves }, [view]);
  if (game.gone)
    return (
      <main className="page" data-gone>
        <h1>This game is gone</h1>
        <p>{game.gone}</p>
        <button className="btn btn-main" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  if (!view || !saved)
    return (
      <main className="page" data-loading>
        <p className="note">{game.trouble ?? "Fetching the game."}</p>
        <button className="btn" onClick={onLeave}>
          Back
        </button>
      </main>
    );
  if (view.status === "waiting") return <Invite entry={entry} view={view} onBack={onLeave} onGone={onLeave} />;
  const ended = view.result && view.result.by !== "game" ? { by: view.result.by, seat: view.result.seat!, winners: view.result.winners } : null;
  const seat: OnlineSeat = { seat: view.seat, busy: game.busy, standing: view.standing, deadline: view.deadline, ended, trouble: game.trouble, send: game.move, setStanding: game.standing, resign: game.resign, leave: onLeave,
    left: view.left,
    unread: lastChat(view) > seen,
    chat: () => setPanel("chat"),
    handover: () => setPanel("handover"),
    rematch: { text: !view.rematch ? "Rematch" : view.rematch.mine ? "To the rematch" : "Join the rematch", go: () => game.rematch(onOpen) },
  };
  return (
    <>
      <Table theme={theme} saved={saved} onChange={() => undefined} onRules={onRules} onSettings={onSettings} online={seat} />
      {panel === "chat" && <Chat view={view} names={saved.names} busy={game.busy} onSay={game.say} onClose={() => (setSeen(lastChat(view)), setPanel(null))} />}
      {panel === "handover" && <Handover entry={entry} onClose={() => setPanel(null)} />}
    </>
  );
}

/** How long the news of the last move stays over the map, in ms: time to read one sentence. */
const NEWS_STAYS = 5000;
/** Where a move did more (a card, then a follower to the court, then a region decided), each message has this long before the next. */
const NEWS_EACH = 3500;

function Table({ theme, saved, onChange, onRules, onSettings, onCamp, online }: { theme: Theme; saved: Saved; onChange: (s: Saved | null) => void; onRules: () => void; onSettings: () => void; /** On this device: back to where games start. The game waits there. */ onCamp?: () => void; online?: OnlineSeat }) {
  const states = React.useMemo(() => replay(saved), [saved]);
  const live = states.at(-1)!;
  const names = saved.names;
  const [sel, setSel] = React.useState<Sel | null>(null);
  /** Looking back: the number of the position on screen. */
  const [back, setBack] = React.useState<number | null>(null);
  const [popup, setPopup] = React.useState<Popup>(null);
  // History has a step for each action: a card and the summons after it are two (the owner's choice, 29 December 2026).
  const told = React.useMemo(() => perAction(states), [states]);
  const story = React.useMemo(() => storyOf(told), [told]);
  /** What stands under the map while looking back: the timeline, the log, both or neither. */
  const [view, setView] = React.useState<View>(loadView);
  const turnOn = (change: Partial<View>) => {
    const next = { ...view, ...change };
    setView(next);
    storeView(next);
  };
  /** History: the map shows a moment of the game, the last one first. */
  const lookBack = () => {
    setSel(null);
    setPopup(null);
    setBack(told.length - 1);
  };

  const seat = live.turn;
  const looking = back !== null;
  /** Online the game can end outside its rules, and only one seat is played here. */
  const over = !!live.result || !!online?.ended;
  const mine = !online || online.seat === seat;
  /** A lesson of the tutorial: the step it is at says what can be tapped. */
  const lesson = online ? null : lessonOf(saved);
  /** This player left a game that the others play on. */
  const gaveUp = !!online?.left[online.seat];
  const ways = React.useMemo(() => (sel ? waysOf(live, seat, sel.card) : []), [live, seat, sel?.card]);
  const step = sel ? nextPicks(ways, sel.picks) : null;
  const effect = step?.done ?? null;
  const after = effect ? afterEffect(live, effect) : null;
  const summons = after ? summonsOf(after) : [];
  const move: Move | null = sel && effect && (sel.summon || !summons.length) ? { t: "play", seat, card: sel.card, effect, summon: sel.summon } : null;
  // The card in hand shows on the map what it does. The follower chosen for the court stays in its region,
  // held up, until the move is confirmed: only then is it seen going to the court.
  const shown: GameState = looking ? told[back] : (after ?? (sel ? previewOf(live, sel.card, sel.picks) : live));

  // How long the follower of the last move is on its way to a court. One this player chose hung over the board and
  // goes at once; another move shows its card first, and its follower comes up before it goes.
  const lastMove = saved.moves.at(-1);
  const own = !online && !!lastMove && !saved.computers?.[lastMove.seat];
  const carded = lastMove?.t === "play" && lastMove.effect.t !== "none";
  const onWay = still() ? 0 : own ? FLIGHT * 0.85 : (carded ? tempo.card : 0) + SUMMON * 0.9;

  /** A region was decided: the map shows it first, unless the player wants no movement. */
  const showStruggle = () => {
    setPopup(pace.settle > 0 && !still() ? "settle" : "struggle");
  };
  const commit = (m: Move) => {
    if (online) {
      setSel(null);
      setPopup(null);
      return online.send(m);
    }
    const next = applyMove(live, m);
    onChange(afterMove({ ...saved, moves: [...saved.moves, m] }));
    setSel(null);
    if (next.events.some((e) => e.t === "struggle") && !next.result) showStruggle();
    else setPopup(null);
  };
  // Online, moves arrive from the server: a region that was decided meanwhile is shown as on one device.
  // Before the screen is drawn, so that nothing is asked for a moment first.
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
    // In a lesson the computer plays what the lesson has written for it, and only when its step has come.
    const reply = lesson ? (lesson.step.k === "watch" ? lesson.step.reply : null) : chooseMove(live, computer);
    if (!reply) return;
    const timer = setTimeout(() => commitRef.current(reply), pace.think);
    return () => clearTimeout(timer);
  }, [computer, looking, popup, live, lesson?.step]);
  const toStep = (step: number) => {
    setSel(null);
    setPopup(null);
    onChange(goToStep(saved, step));
  };
  /** The end of a lesson: on to the next one, or back to the start. */
  const lessonDone = () => {
    if (!lesson) return;
    markDone(lesson.lesson.id);
    onChange(lesson.lesson.id === "first" ? startLesson("end", names[0]) : null);
  };
  /** The one thing the lesson lets the player tap now. */
  const tap = lesson && tapOf(lesson.step, sel);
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
  // The followers a card places lie on it. One is taken up, the first unless another was tapped, and goes to the region tapped next.
  const places = !!sel && ways.some((w) => w.picks.some((p) => p.k === "put"));
  const lying = sel && places ? onCard(live, sel.card, sel.picks) : [];
  // In a lesson it is the follower the step is about.
  const held = !effect && lying.length ? (tap?.k === "put" ? tap.faction : sel!.held && lying.includes(sel!.held) ? sel!.held : lying[0]) : undefined;
  /** The move whose news was tapped away. */
  const [read, setRead] = React.useState(-1);
  /** Which message of the last move stands over the map: they come one after the other, as the actions did. */
  const [newsAt, setNewsAt] = React.useState(0);
  // The news of the last move goes away by itself: History is where a move is looked at again.
  React.useEffect(() => {
    setNewsAt(0);
    const n = Math.max(1, live.events.filter((e) => e.t !== "end").length);
    const each = n > 1 ? NEWS_EACH : NEWS_STAYS;
    const timers = Array.from({ length: n }, (_, i) => setTimeout(() => (i + 1 < n ? setNewsAt(i + 1) : setRead(saved.moves.length)), (i + 1) * each));
    return () => timers.forEach(clearTimeout);
  }, [saved.moves.length]);
  /** Where the card lay in the hand, for its way up. */
  const from = React.useRef<From>(null);
  const pass = () => (live.passes === names.length - 1 ? setPopup("pass") : commit({ t: "pass", seat }));
  /** The card on its way back into the hand: it is seen going, and its place in the hand waits for it. */
  const [leaving, setLeaving] = React.useState<{ index: number; card: CardId } | null>(null);
  // A card that came back is drawn anew: an iPhone otherwise keeps part of the empty place it left over it.
  const [back1, setBack1] = React.useState(0);
  const lastBack = React.useRef(-1);
  const putBack = () => sel && ((lastBack.current = sel.index), setLeaving({ index: sel.index, card: sel.card }), setSel(null));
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

  const offered: Pick[] = looking || !sel || move ? [] : effect ? summons.map((s) => ({ k: "piece", ...s })) : step!.choices.filter((c) => c.k !== "put" || c.faction === held).map(onMap);
  const choices = lesson ? offered.filter((c) => tap && samePick(c, onMap(tap))) : offered;
  const mayPlay = (card: CardId) => !lesson || (lesson.step.k === "play" && lesson.step.card === card);
  const words = lesson && !looking ? wordsOf(lesson.step, sel, theme) : null;
  const before = lesson && stepBefore(lesson.lesson, lesson.index);
  /** The guide's card lies in the place of the hand, or above it; while a card is played its words stand beside that card. */
  const guide = lesson && words && words.at !== "prompt" && (
    <Guide
      theme={theme}
      lesson={lesson.lesson}
      step={lesson.step}
      index={lesson.index}
      words={words}
      state={live}
      names={names}
      waiting={popup === "settle"}
      onBack={before === null ? null : () => toStep(before!)}
      onNext={() => (lesson.index + 1 < lesson.lesson.steps.length ? toStep(lesson.index + 1) : lessonDone())}
      onPlayOn={live.result ? null : () => (markDone(lesson.lesson.id), onChange(playOn(saved)))}
    />
  );
  /** The hand makes way for the guide's card, unless the step is about the hand. */
  const handAway = !!sel || (!!words && words.at === "card");
  const chosen: Pick[] = !sel || looking ? [] : !effect ? sel.picks.map(onMap) : sel.summon ? [{ k: "piece", ...sel.summon }] : [];
  const struggle = live.events.find((e) => e.t === "struggle");
  /** The map is showing a power struggle: nothing is asked until it has. */
  const settling = popup === "settle";
  const prompt = settling && struggle?.t === "struggle"
      ? struggleText(theme, struggle.region, struggle.result)
    : over
      ? ""
      : lesson && sel
        ? words!.text
      : lesson && !computer
        ? lesson.step.k === "pass" ? "Your turn: pass." : ""
      : !sel
        ? computer
          ? `${names[seat]} is thinking.`
          : !mine
            ? gaveUp
              ? `You are out of the game. ${names[seat]} plays.`
              : online.standing
              ? `You pass until ${names[seat]} plays a card.`
              : `Waiting for ${names[seat]}.`
          : live.players[seat].hand.length
            ? `${online ? "Your turn" : names[seat]}: play a card or pass.`
          : `${names[seat]} has no cards left, and passes.`
        : move
          ? `${theme.cards[sel.card].name}${sel.summon ? `, and summon the ${theme.factions[sel.summon.faction].name} from ${theme.regions[sel.summon.region]}` : ""}. Confirm?`
          : effect
            ? `${effect.t === "none" ? `${theme.cards[sel.card].name} has no effect now. ` : ""}Choose a follower to summon to your court.`
            : promptText(theme, live, sel.card, sel.picks, step!.choices, held);

  const last = live.events.filter((e) => e.t !== "end");
  /** The card that is out of the hand: taken up, or on its way back. */
  const up = looking || over ? null : (sel ?? leaving);

  return (
    <div className="table" data-turn={seat} data-over={live.result ? "" : undefined} data-looking={looking ? "" : undefined} data-log-open={looking && view.log ? "" : undefined} data-card-up={sel && !looking ? "" : undefined} data-lesson={lesson?.lesson.id}>
      <header className="bar">
        <button className="btn btn-icon" onClick={() => setPopup("menu")} aria-label="Menu" data-menu>
          <Sign name="menu" />
        </button>
        {/* The others sit across the table: their courts are above the map, and their pieces come from there. */}
        <Courts after={onWay} theme={theme} state={shown} cards={looking ? shown : live} names={names} seats={names.map((_, i) => i).filter((i) => i !== me)} turn={over ? -1 : seat} deadline={online?.deadline} left={online?.left} />
      </header>

      {looking && (
        // Looking back: a band says so, with the way back on it.
        <div className="band" data-band>
          <p aria-live="polite">
            <Sign name="history" /> <b>History</b> <span data-prompt>{back === 0 ? "the start of the game" : `move ${back} of ${told.length - 1}`}</span>
          </p>
          <button className="band-leave" onClick={() => setBack(null)} aria-label="Back to the game" title="Back to the game" data-leave-history>
            <Sign name="close" />
          </button>
        </div>
      )}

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
        {/* The buttons on the map: History, and in it what stands under the map. A sign with its name under it. */}
        <div className="map-tools">
          {looking ? (
            <>
              <button className="btn tool" aria-pressed={view.time} onClick={() => turnOn({ time: !view.time })} data-timeline-button>
                <Sign name="timeline" />
                <span>Timeline</span>
              </button>
              <button className="btn tool" aria-pressed={view.log} onClick={() => turnOn({ log: !view.log })} data-log-button>
                <Sign name="log" />
                <span>Log</span>
              </button>
            </>
          ) : (
            <>
              <button className="btn tool" onClick={lookBack} disabled={states.length < 2} title="History: look back at every move" data-history>
                <Sign name="history" />
                <span>History</span>
              </button>
              {/* Online: the chat of the table, with a mark while something in it was not read. */}
              {online && (
                <button className="btn tool" onClick={online.chat} aria-label={online.unread ? "Chat, something new" : "Chat"} data-chat data-unread={online.unread ? "" : undefined}>
                  <Sign name="chat" />
                  <span>Chat</span>
                </button>
              )}
            </>
          )}
        </div>
        {/* Looking back, the news of the move on the map stands there as long as the move does. */}
        {looking && back! > 0 && (
          <p className="news news-then" data-news-then>
            <News theme={theme} names={names} events={told[back!].events.filter((e) => e.t !== "end")} />
          </p>
        )}
        {!sel && !looking && last.length > 0 && !over && read !== saved.moves.length && (
          // What the last move did lies over the head of the map for a moment, one message for each action. A tap puts it away sooner.
          <button className="news" onClick={() => setRead(saved.moves.length)} data-news>
            <News theme={theme} names={names} events={last.slice(newsAt, newsAt + 1)} />
          </button>
        )}
      </div>

      <footer className="foot">
        {online?.trouble && (
          <p className="trouble" role="alert" data-trouble>
            {online.trouble}
          </p>
        )}
        {over && !looking && guide ? (
          // The end of a lesson's game: the guide tells how it ended, and has the way on.
          <div className="play play-guide">{guide}</div>
        ) : over && !looking ? (
          <End theme={theme} state={live} names={names} ended={online?.ended ?? null} again={online ? online.rematch.text : "New game"} onNew={online ? online.rematch.go : () => onChange(null)} onLeave={online ? online.leave : onCamp} busy={online?.busy} onBack={lookBack} />
        ) : looking ? (
          <LookBack theme={theme} names={names} story={story} at={back} onGo={setBack} view={view} onLeave={() => setBack(null)} />
        ) : (
          // The hand stays where it is. A card taken up rises out of its place in it, over the foot of the map,
          // with beside it what is asked, Back and Confirm; the rest of the hand makes way and comes back with it.
          <div className={up ? "play play-card" : "play"}>
            <div className="turn" data-away={sel ? "" : undefined}>
              <p className="prompt" data-prompt={sel ? undefined : ""} aria-live="polite">
                {sel ? "" : prompt}
              </p>
              {!computer && !settling && !sel && mine && (
                <button className="btn" onClick={pass} disabled={online?.busy || (!!lesson && lesson.step.k !== "pass")} data-pass>
                  Pass
                </button>
              )}
              {/* Online: pass now and on every turn, until someone plays a card or the region is decided. */}
              {online && !settling && !sel && mine && live.passes < names.length - 1 && (
                <button className="btn" onClick={() => online.setStanding(true)} disabled={online.busy} data-pass-on>
                  Keep passing
                </button>
              )}
              {online && !mine && !gaveUp && (
                <button className="btn" disabled={online.busy} onClick={() => online.setStanding(!online.standing)} data-standing>
                  {online.standing ? "Stop passing" : "Keep passing"}
                </button>
              )}
            </div>
            {/* While the computer thinks or a friend online plays, the hand of the person at this side of the table stays in view. */}
            <div className="hand" data-hand={sel ? undefined : ""} data-away={handAway ? "" : undefined} data-n={live.players[computer || !mine ? me : seat].hand.length} aria-busy={online?.busy || undefined} {...(handAway ? { inert: "" } : {})}>
              {live.players[computer || !mine ? me : seat].hand.map((card, i) => (
                <span key={i === lastBack.current ? `${i}-${back1}` : i} className="hand-place" data-out={up?.index === i ? "" : undefined}>
                  <button
                    className="card"
                    disabled={!!computer || settling || !mine || online?.busy || !mayPlay(card)}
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
              <RisenCard key={up.index} theme={theme} card={up.card} from={from.current} leaving={!sel} onGone={() => (setLeaving(null), setBack1((n) => n + 1))}>
                {sel && places && (
                  <Tray
                    theme={theme}
                    factions={placedBy(live, sel.card).map((faction) => ({ faction, n: putTogether(live, sel.card, faction) }))}
                    lying={lying}
                    held={held}
                    onHold={(f) => !lesson && setSel({ ...sel, held: f })}
                  />
                )}
              </RisenCard>
            )}
            {guide}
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
          <Courts after={onWay} theme={theme} state={shown} cards={looking ? shown : live} names={names} seats={[me]} turn={over ? -1 : seat} you={online?.seat} deadline={online?.deadline} left={online?.left} />
        </div>
      </section>
      {looking && view.log && <Log theme={theme} names={names} story={story} at={back} onGo={setBack} last={live} />}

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
          <div className="menu" data-menu-items>
            <button className="btn btn-sign" onClick={() => (setPopup(null), onRules())} data-rules>
              <Sign name="book" /> Rulebook
            </button>
            <button className="btn btn-sign" onClick={() => (setPopup(null), onSettings())} data-settings>
              <Sign name="gear" /> Settings
            </button>
            {!online && !lesson && (
              <button className="btn btn-sign" disabled={!saved.moves.some((m) => !saved.computers?.[m.seat])} onClick={takeBack}>
                <Sign name="undo" /> Take back the last move
              </button>
            )}
            {lesson && (
              <button className="btn btn-sign" onClick={() => toStep(0)} disabled={lesson.index === 0} data-lesson-again>
                <Sign name="undo" /> Start this lesson again
              </button>
            )}
            {online && !over && !gaveUp && (
              <button className="btn btn-sign" onClick={() => (setPopup(null), online.handover())} data-handover>
                <Sign name="handover" /> Play on another device
              </button>
            )}
            {online ? (
              !over && !gaveUp && (
                <button className="btn btn-sign btn-danger" onClick={() => setPopup("resign")} data-resign>
                  <Sign name="flag" /> Resign
                </button>
              )
            ) : (
              !lesson && (
                <button className="btn btn-sign btn-danger" onClick={() => setPopup("leave")}>
                  <Sign name="bin" /> End this game
                </button>
              )
            )}
            {lesson ? (
              // A lesson can be played again, so leaving it throws nothing away.
              <button className="btn btn-sign" onClick={() => onChange(null)} data-end-game>
                <Sign name="back" /> Leave the tutorial
              </button>
            ) : (
              <button className="btn btn-sign" onClick={online ? online.leave : onCamp} data-leave>
                <Sign name="back" /> Back to your games
              </button>
            )}
          </div>
        </Modal>
      )}
      {words && !popup && <Spotlight spots={words.spots} theme={theme} />}
      {popup === "resign" && online && (
        <Modal title="Resign?" onClose={() => setPopup(null)}>
          <p>{names.length > 2 ? "You give up the game, and the others play on without you." : `You give up the game, and ${names[1 - online.seat]} wins.`} This cannot be undone.</p>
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

/** Each player's court: followers per faction, complete sets, and cards left. A card is played once it is confirmed: `cards` is the game without the move that is still being chosen. */
function Courts({ theme, state, cards, names, seats, turn, you, deadline, left, after }: { theme: Theme; state: GameState; cards: GameState; names: string[]; seats: number[]; turn: number; you?: Seat; deadline?: number | null; left?: MatchView["left"]; /** How long a follower is on its way to a court, in ms: its number changes when it is there. */ after?: number }) {
  const teams = teamsOf(state);
  // Who passed since the last card: the seats before the one to move.
  const n = state.players.length;
  const passed = (i: number) => !state.result && Array.from({ length: state.passes }, (_, k) => (((state.turn - 1 - k) % n) + n) % n).includes(i);
  // What each court held before: a number that changes rolls on from it.
  const held = React.useRef<Record<string, number>>({});
  const was = held.current;
  React.useEffect(() => {
    held.current = Object.fromEntries(state.players.flatMap((p, i) => FACTIONS.map((f) => [`${i}:${f}`, p.court[f]])));
  });
  return (
    <ul className="courts" aria-label="The courts">
      {seats.map((i) => [i, state.players[i]] as const).map(([i, p]) => (
        <li key={i} className={`court${i === turn ? " court-turn" : ""}${passed(i) ? " court-passed" : ""}`} data-court={i} data-passed={passed(i) ? "" : undefined}>
          <span className="court-name">
            {names[i]}
            {i === you && <small> you</small>}
            {left?.[i] && <small data-left={i}> {left[i] === "resign" ? "resigned" : "out of time"}</small>}
            {passed(i) && <span className="sr"> passed</span>}
            {teams.length < names.length && <small> team {teams.findIndex((t) => t.includes(i)) + 1}</small>}
          </span>
          <small className="court-cards">{i === turn && deadline ? <TimeLeft until={deadline} /> : null}</small>
          <Pile theme={theme} played={cards.players[i].played} hand={cards.players[i].hand.length} />
          <span className="court-row">
            {FACTIONS.map((f) => (
              <span key={f} className="court-n" aria-label={`${p.court[f]} ${theme.factions[f].name}`} data-court-n={f}>
                <PieceIcon theme={theme} faction={f} /> <Arrived key={p.court[f]} n={p.court[f]} was={was[`${i}:${f}`]} after={after} />
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A number of followers in a court. One that has just changed keeps the old number until the follower is there,
 * and then rolls on to the new one in one movement: the old number leaves upwards and the new one comes from below.
 */
function Arrived({ n, was, after }: { n: number; was: number | undefined; after?: number }) {
  // Both as they were when the number changed: the next move has another time on its way, and a wait
  // that changed would start the roll again from the old number.
  const [old] = React.useState(was);
  const [wait] = React.useState(after);
  if (old === undefined || old === n) return <span className="court-roll">{n}</span>;
  return (
    <span className="court-roll court-rolls" data-rolls data-was={old} style={wait === undefined ? undefined : ({ "--after": `${wait}ms` } as React.CSSProperties)}>
      <span className="court-old" aria-hidden="true">
        {old}
      </span>
      <span className="court-in">{n}</span>
    </span>
  );
}

/** The end takes the place of the hand, so the map stays in view. */
function End({ theme, state, names, ended, again, onNew, onLeave, busy, onBack }: { theme: Theme; state: GameState; names: string[]; ended: OnlineSeat["ended"]; again: string; onNew: () => void; onLeave?: () => void; busy?: boolean; onBack: () => void }) {
  const winners = ended?.winners ?? state.result!.winners;
  return (
    <div className="end" data-end>
      <h2>{listed(winners.map((w) => names[w]))} {winners.length > 1 ? "win" : "wins"}</h2>
      <p>{ended ? `${names[ended.seat]} ${ended.by === "resign" ? "resigned" : "ran out of time"}.` : resultText(theme, names, state, state.result!)}</p>
      <div className="row">
        <button className="btn" onClick={onBack}>
          Look back
        </button>
        {onLeave && (
          <button className="btn" onClick={onLeave} data-leave>
            Your games
          </button>
        )}
        <button className="btn btn-main" onClick={onNew} disabled={busy} data-new>
          {again}
        </button>
      </div>
    </div>
  );
}
