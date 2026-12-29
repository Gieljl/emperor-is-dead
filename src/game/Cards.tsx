import * as React from "react";
import { createPortal } from "react-dom";
import { CARDS, CardId, FACTIONS, Faction, SUPPORT_OF } from "./engine/data";
import { contours, flowing, hills } from "./map/contours";
import { GROUND, NIGHT, PALE } from "./map/draw";
import { Block, WoodPiece, Wood } from "./pieces";
import { still } from "./settings";
import { Theme } from "./themes/theme";

// A card is a playing card: a picture of what it does, drawn with the pieces of
// the game on the ground of the map, its name, and its text once it is taken up.

/** The picture is drawn in this box, around its middle; a card shows as much of it as its shape has room for. */
const BOX = [-80, -50, 80, 50] as const;
/** The lines of the open sand, as round the map. */
const SAND = "#d99a57";

const lines = new Map<CardId, string>();
/** The contour lines under a picture: other hills on every card. */
function groundOf(card: CardId): string {
  if (!lines.has(card)) {
    const rough = hills(46, 11 + CARDS.indexOf(card));
    const height = (x: number, y: number) => rough(x, y) * 3.2 + Math.hypot(x, y * 1.6) / 30;
    lines.set(card, contours(height, BOX, 4).map((l) => flowing(l.points)).join(""));
  }
  return lines.get(card)!;
}

/**
 * The open ground of the cards that belong to no faction, each its own hour of the desert, so that they are told
 * apart in a hand where only a strip of each shows: night, dusk, rock and dawn.
 */
const HOUR: Partial<Record<CardId, string>> = { negotiate: "#5b3d2a", manoeuvre: "#3f4d5a", outmanoeuvre: "#4b3350" };

/** The ground of a card: the home of its faction, or the open sand. */
function Ground({ card }: { card: CardId }) {
  const home = SUPPORT_OF[card];
  return (
    <>
      <rect x={BOX[0]} y={BOX[1]} width={BOX[2] - BOX[0]} height={BOX[3] - BOX[1]} fill={home ? `url(#home-${home})` : (HOUR[card] ?? NIGHT)} />
      <path d={groundOf(card)} fill="none" stroke={home ? NIGHT : SAND} strokeWidth={home ? 0.9 : 0.8} opacity={home ? 0.3 : 0.45} />
    </>
  );
}

/** Two arrows that pass each other: these change places. */
function Swap({ x = 0, y = 0, wide = 13 }: { x?: number; y?: number; wide?: number }) {
  const arrow = `M${-wide} -5Q0 -15 ${wide} -5m-7.5 -3.5l7.5 3.5l-2.5 -8`;
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke={PALE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={arrow} />
      <path d={arrow} transform="rotate(180)" />
    </g>
  );
}

const piece = (theme: Theme, faction: Wood, x: number, y: number, turn = 0, size = 0.8) => (
  <g key={`${faction}${x}`} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
    <Block theme={theme} faction={faction} />
  </g>
);

/** A piece of land as on the map: a pale coast round ground with a slope. */
const land = (d: string, fill: string) => (
  <>
    <path d={d} fill={PALE} stroke={PALE} strokeWidth="5" strokeLinejoin="round" />
    <path d={d} fill={fill} stroke={NIGHT} strokeWidth="1.6" strokeLinejoin="round" />
  </>
);

/** The round card of a struggle, with its place in the order. */
const round = (x: number, n: number, fill: string, marked = false) => (
  <g transform={`translate(${x} 2)`}>
    <circle r="19" cx="2" cy="3" fill="#0b1014" fillOpacity=".45" />
    <circle r="19" fill={fill} stroke={PALE} strokeWidth="3" />
    <text y="8" className="face-number" fill={NIGHT}>
      {n}
    </text>
    {marked && <circle cx="14" cy="-14" r="5.5" fill={NIGHT} stroke={PALE} strokeWidth="2" />}
  </g>
);

/** What the card does, shown with the pieces it moves. */
function Scene({ theme, card }: { theme: Theme; card: CardId }) {
  const support = SUPPORT_OF[card];
  if (support) return <>{[piece(theme, support, -17, 3, -5), piece(theme, support, 18, 1, 6)]}</>;
  switch (card) {
    case "assemble":
      return <>{FACTIONS.map((f, i) => piece(theme, f, (i - 1) * 33, i === 1 ? 4 : 0, [-6, 3, 7][i]))}</>;
    case "negotiate":
      return (
        <>
          {round(-33, 2, GROUND.lancaster.light)}
          {round(33, 5, GROUND.northumbria.light, true)}
          <Swap wide={9} y={2} />
        </>
      );
    case "manoeuvre":
      // Two regions anywhere: each a land of its own.
      return (
        <>
          {land("M-52 -22Q-30 -27 -21 -12Q-17 6 -24 19Q-40 27 -53 20Q-62 4 -52 -22Z", GROUND.strathclyde.light)}
          {land("M24 -18Q40 -27 53 -19Q61 -2 53 19Q38 26 23 18Q17 2 24 -18Z", GROUND.lancaster.light)}
          {piece(theme, "any", -38, 0, -6, 0.62)}
          {piece(theme, "any", 38, 0, 5, 0.62)}
          <Swap />
        </>
      );
    default:
      // Two regions with a border between them: one follower for two.
      return (
        <>
          {land("M-52 -20Q-28 -28 -6 -22Q-1 0 -8 22Q-32 27 -52 20Q-60 2 -52 -20Z", GROUND.strathclyde.light)}
          {land("M-6 -22Q24 -29 55 -19Q62 2 54 20Q22 28 -8 22Q-1 0 -6 -22Z", GROUND.northumbria.light)}
          {piece(theme, "any", -34, 0, -6, 0.62)}
          {piece(theme, "any", 19, -4, 5, 0.62)}
          {piece(theme, "any", 40, 5, -4, 0.62)}
          <Swap x={-6} wide={9} />
        </>
      );
  }
}

/** The picture of a card: its ground, and on it what the card does. `bare` leaves the pieces out. */
export function Picture({ theme, card, bare }: { theme?: Theme; card: CardId; bare?: boolean }) {
  return (
    <svg viewBox={`${BOX[0]} ${BOX[1]} ${BOX[2] - BOX[0]} ${BOX[3] - BOX[1]}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <Ground card={card} />
      {!bare && theme && <Scene theme={theme} card={card} />}
    </svg>
  );
}

/** How long a card is on its way up out of the hand, and back into it. The hand makes way in the same time (--slide). */
const WAY = 250;
const EASE = "cubic-bezier(0.3, 0, 0.2, 1)";

/**
 * How a court shows its cards. Three proposals stand beside each other until the owner has chosen
 * (the trial version sets `data-piles`): the number on each card, a fan beside a pile, or words.
 */
export type Piles = "numbers" | "fan" | "words";
const PILES: Piles[] = ["numbers", "fan", "words"];
/** The trial version says so when another proposal is chosen. */
const onProposal = (heard: () => void) => (addEventListener("proposal", heard), () => removeEventListener("proposal", heard));
export const pilesNow = (): Piles => PILES.find((p) => typeof document !== "undefined" && p === document.documentElement.dataset.piles) ?? "numbers";

/** Where the card taken up stood when it was played: its way to the pile starts there. */
let risenAt: { card: CardId; box: DOMRect } | null = null;

/** A card that is played is seen once, large, before it lies on the pile: this long on its way there, and this long in view first when another player plays it. */
const TO_PILE = 550;
const SHOWN = 900;
/** The size at which a card of another player is shown before it goes to the pile. */
const SHOW = { width: 110, height: 150 };

/** The back of a card: the open sand at night, in a rim of paper. */
function Back() {
  return (
    <span className="back">
      <Picture card="assemble" bare />
    </span>
  );
}

/**
 * The cards of a player beside the court: those still in the hand, face down, and those played, in a pile.
 * Only the last one played lies face up, for everyone to see. A card that is played goes there in sight.
 */
export function Pile({ theme, played, hand }: { theme: Theme; played: CardId[]; hand: number }) {
  const how = React.useSyncExternalStore(onProposal, pilesNow, pilesNow);
  const root = React.useRef<HTMLSpanElement>(null);
  /** The card on its way to the pile: until it lies there, the pile is as it was. */
  const [flight, setFlight] = React.useState<{ card: CardId; from: DOMRect | null; own: boolean } | null>(null);
  const seen = React.useRef(played.length);
  React.useLayoutEffect(() => {
    const was = seen.current;
    seen.current = played.length;
    const card = played.at(-1);
    if (played.length !== was + 1 || !card || still() || !root.current?.animate) return setFlight(null);
    const own = !!root.current.closest(".mine") && risenAt?.card === card;
    setFlight({ card, from: own ? risenAt!.box : (root.current.querySelector("[data-in-hand]")?.getBoundingClientRect() ?? null), own });
    risenAt = null;
  }, [played.length]);
  const lying = flight ? played.slice(0, -1) : played;
  const inHand = flight ? hand + 1 : hand;
  const last = lying.at(-1);
  const said = `${hand} ${hand === 1 ? "card" : "cards"} in the hand. ${played.length ? `${played.length} played, the last one ${theme.cards[played.at(-1)!].name}` : "No card played yet"}.`;
  const top = (n?: boolean) => (
    <span className={last ? "pile-card" : "pile-card pile-none"} data-pile-top>
      {last && <Picture theme={theme} card={last} />}
      {n && last && <b className="pile-count">{lying.length}</b>}
    </span>
  );
  return (
    <span ref={root} className={`pile pile-${how}`} role="img" aria-label={said} title={said} data-pile={played.length} data-last={played.at(-1)}>
      {how === "numbers" && (
        <>
          <span className={inHand ? "pile-card pile-back" : "pile-card pile-none"} data-in-hand>
            {inHand > 0 && <Back />}
            {inHand > 0 && <b className="pile-count">{inHand}</b>}
          </span>
          {top(true)}
        </>
      )}
      {how === "fan" && (
        <>
          <span className="fan" style={{ "--n": inHand } as React.CSSProperties} data-in-hand>
            {Array.from({ length: inHand }, (_, i) => (
              <span key={i} className="fan-card" style={{ "--i": i } as React.CSSProperties}>
                <Back />
              </span>
            ))}
          </span>
          <span className="stack" style={{ "--n": Math.max(0, lying.length - 1) } as React.CSSProperties}>
            {lying.slice(1).map((_, i) => (
              <span key={i} className="stack-under" style={{ "--i": lying.length - 1 - i } as React.CSSProperties} />
            ))}
            {top()}
          </span>
        </>
      )}
      {how === "words" && (
        <>
          <span className="pile-said">
            <span data-in-hand>{inHand} in hand</span>
            <span>{lying.length} played</span>
          </span>
          {top()}
        </>
      )}
      {flight && <Flight theme={theme} {...flight} to={() => root.current?.querySelector("[data-pile-top]")?.getBoundingClientRect()} onLanded={() => setFlight(null)} />}
    </span>
  );
}

/** A played card on its way to the pile: from where it was taken up, or out of the hand of another player, who shows it first. */
function Flight({ theme, card, from, own, to, onLanded }: { theme: Theme; card: CardId; from: DOMRect | null; own: boolean; to: () => DOMRect | undefined; onLanded: () => void }) {
  const el = React.useRef<HTMLSpanElement>(null);
  const landed = React.useRef(onLanded);
  landed.current = onLanded;
  const pile = to();
  // Its own card flies from where it stood. Another player's is shown beside that player's pile, inside the screen.
  const below = !!pile && pile.top < innerHeight / 2;
  const box =
    own && from
      ? { left: from.left, top: from.top, width: from.width, height: from.height }
      : pile && { ...SHOW, left: Math.max(8, Math.min(innerWidth - SHOW.width - 8, pile.left + pile.width / 2 - SHOW.width / 2)), top: below ? pile.bottom + 12 : pile.top - SHOW.height - 12 };
  React.useLayoutEffect(() => {
    if (!el.current || !box || !pile) return landed.current();
    const onto = (r: DOMRect) => `translate(${r.left - box.left}px, ${r.top - box.top}px) scale(${r.width / box.width}, ${r.height / box.height})`;
    const steps = own || !from ? [{ transform: "none" }, { transform: onto(pile) }] : [{ transform: onto(from), opacity: 0.4 }, { transform: "none", opacity: 1, offset: 0.2 }, { transform: "none", offset: SHOWN / (SHOWN + TO_PILE) }, { transform: onto(pile) }];
    const flight = el.current.animate(steps, { duration: own || !from ? TO_PILE : SHOWN + TO_PILE, easing: EASE, fill: "forwards" });
    flight.onfinish = () => landed.current();
    return () => flight.cancel();
  }, []);
  if (!box) return null;
  return createPortal(
    <span ref={el} className="to-pile" style={box} data-to-pile={card}>
      <CardFace theme={theme} card={card} />
    </span>,
    document.body,
  );
}

/**
 * The face of a card. In the hand it is its picture and its name; taken up it is larger and has its text.
 * `tray` takes the place of the drawn pieces: the followers that lie on the card.
 */
export function CardFace({ theme, card, text, tray }: { theme: Theme; card: CardId; text?: boolean; tray?: React.ReactNode }) {
  return (
    <>
      <span className="face-picture">
        <Picture theme={theme} card={card} bare={!!tray} />
        {tray}
      </span>
      <strong className="face-name">{theme.cards[card].name}</strong>
      {text && <span className="face-text">{theme.cards[card].text}</span>}
    </>
  );
}



/** Where a card lay in the hand when it was taken up. */
export type From = { left: number; top: number; width: number; height: number } | null;

/**
 * The card taken up from the hand: it rises out of its place, larger, over the foot of the map, which stays as it is.
 * A card that places followers has them on it: they come from the supply.
 */
export function RisenCard({ theme, card, from, leaving, onGone, children }: { theme: Theme; card: CardId; from: From; leaving?: boolean; onGone?: () => void; children?: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  /** From its place up here to its place in the hand. */
  const down = () => {
    const [el, to] = [box.current, box.current?.getBoundingClientRect()];
    // Its place in the hand as it lies now, if the hand is there: a short phone moves the hand while a card is up.
    const slot = document.querySelector(".hand-place[data-out] .card")?.getBoundingClientRect();
    if (slot?.width) from = slot;
    return el?.animate && from && to?.width && !still() ? `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` : null;
  };
  // Where it stands, for its way to the pile once it is played. Put back, it goes nowhere.
  React.useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect();
    risenAt = !leaving && at?.width ? { card, box: at } : null;
  });
  React.useLayoutEffect(() => {
    const rise = down();
    if (!rise) return;
    const flight = box.current!.animate([{ transform: rise }, { transform: "none" }], { duration: WAY, easing: EASE });
    return () => flight.cancel();
  }, []);
  // Put back, it goes the same way down, and only then lies in the hand again.
  const gone = React.useRef(onGone);
  gone.current = onGone;
  React.useLayoutEffect(() => {
    if (!leaving) return;
    const fall = down();
    if (!fall) return gone.current?.();
    const flight = box.current!.animate([{ transform: "none" }, { transform: fall }], { duration: WAY, easing: EASE, fill: "forwards" });
    flight.onfinish = () => gone.current?.();
    return () => flight.cancel();
  }, [leaving]);
  return (
    <div ref={box} className={leaving ? "risen risen-leaving" : "risen"} data-chosen={leaving ? undefined : card} data-leaving={leaving ? card : undefined}>
      <CardFace theme={theme} card={card} text tray={children} />
    </div>
  );
}

interface TrayProps {
  theme: Theme;
  /** The factions of the card, and how many followers of each it places together. */
  factions: { faction: Faction; n: number }[];
  /** Those that still lie on the card. */
  lying: Faction[];
  /** The one taken up: it goes to the region tapped next. */
  held?: Faction;
  onHold: (f: Faction) => void;
}

/** The followers a card places: they come from the supply and lie on the card until each has its region. */
export function Tray({ theme, factions, lying, held, onHold }: TrayProps) {
  // Only when the card is taken up do they come from the supply: one put back on the card was there already.
  const fresh = React.useRef(true);
  React.useEffect(() => {
    fresh.current = false;
  }, []);
  const choice = lying.length > 1;
  let nth = 0;
  return (
    <span className="tray" data-tray-of={factions.length}>
      {factions.map(({ faction, n }) => {
        const here = lying.includes(faction);
        const name = `${n} ${theme.factions[faction].name}`;
        const woods = Array.from({ length: n }, (_, i) => <Lying key={`${i}${here}`} theme={theme} faction={faction} here={here} nth={nth++} fresh={fresh.current} />);
        // A follower that can be taken up has a dashed edge, the one taken up a solid one, as on the map.
        return choice && here ? (
          <button key={faction} className="tray-place" aria-pressed={held === faction} aria-label={name} onClick={() => onHold(faction)} data-take={faction}>
            {woods}
          </button>
        ) : (
          <span key={faction} className="tray-place" role="img" aria-label={here ? name : `${name}, placed`}>
            {woods}
          </span>
        );
      })}
    </span>
  );
}

/** One follower on the card, or the place it left, which is empty: no shadow stays behind (the owner, 28 December 2026). */
function Lying({ theme, faction, here, nth, fresh }: { theme: Theme; faction: Faction; here: boolean; nth: number; fresh: boolean }) {
  const el = React.useRef<HTMLSpanElement>(null);
  /** How it got here: from the supply, or back from the map. */
  const [came] = React.useState(fresh ? "tray-in" : "tray-back");
  React.useLayoutEffect(() => {
    const [me, supply] = [el.current?.getBoundingClientRect(), document.querySelector(`[data-supply-from="${faction}"]`)?.getBoundingClientRect()];
    if (!here || !fresh || !me?.width || !supply?.width) return;
    el.current!.style.setProperty("--dx", `${supply.left + supply.width / 2 - me.left - me.width / 2}px`);
    el.current!.style.setProperty("--dy", `${supply.top + supply.height / 2 - me.top - me.height / 2}px`);
    el.current!.style.setProperty("--nth", String(nth));
    el.current!.style.setProperty("--small", String(supply.width / me.width));
  }, []);
  return here ? (
    <span ref={el} className={`tray-wood ${came}`} data-tray={faction}>
      <WoodPiece theme={theme} faction={faction} />
    </span>
  ) : (
    <span className="tray-wood tray-gone" data-gone />
  );
}
