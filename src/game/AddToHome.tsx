/**
 * How to put the game on the Home Screen: a moving picture of a phone that
 * plays the taps one after the other, beside the same steps in words.
 */
import * as React from "react";
import { installPrompt, isAndroid, isIos } from "./device";
import { FACTIONS } from "./engine/data";
import { Theme } from "./themes/theme";

type Phone = "ios" | "android";
type Scene = "page" | "menu" | "sheet" | "confirm" | "app";

interface Step {
  scene: Scene;
  /** Where the finger taps in the picture (200 × 300). */
  tap: [number, number];
  text: React.ReactNode;
  more?: string;
}

const stepsOf = (title: string): Record<Phone, Step[]> => ({
  ios: [
    {
      scene: "page",
      tap: [174, 273],
      text: (
        <>
          In Safari, tap <b>•••</b> beside the address bar.
        </>
      ),
      more: "A Share button there instead (iPad, older iPhones)? Tap it and go to step 3.",
    },
    {
      scene: "menu",
      tap: [112, 160],
      text: (
        <>
          Tap <b>Share</b>.
        </>
      ),
    },
    {
      scene: "sheet",
      tap: [100, 249],
      text: (
        <>
          Scroll down and tap <b>Add to Home Screen</b>.
        </>
      ),
    },
    {
      scene: "confirm",
      tap: [168, 122],
      text: (
        <>
          Leave <b>Open as Web App</b> on and tap <b>Add</b>.
        </>
      ),
    },
    { scene: "app", tap: [48, 124], text: <>Open {title} from your Home Screen.</> },
  ],
  android: [
    {
      scene: "page",
      tap: [181, 37],
      text: (
        <>
          In Chrome, tap <b>⋮</b> beside the address bar.
        </>
      ),
    },
    {
      scene: "menu",
      tap: [120, 128],
      text: (
        <>
          Tap <b>Install and create shortcut</b>.
        </>
      ),
      more: "Or: Add to Home screen, or Install app.",
    },
    {
      scene: "confirm",
      tap: [150, 194],
      text: (
        <>
          Tap <b>Install</b>.
        </>
      ),
    },
    { scene: "app", tap: [48, 124], text: <>Open {title} from your Home Screen.</> },
  ],
});

/** How long a step stays on screen; the last one also shows the app opening. */
const STEP_MS = 3200;
const LAST_MS = 5000;

/** The game's own page is dark; what the phone itself shows (its bars, menus and questions) is light. */
const PAGE = "var(--night)";
const PALE = "var(--pale)";
const PAPER = "var(--card)";
const INK = "var(--card-ink)";
const GREY = "var(--pale-dim)";
const SAND = "var(--sand)";

const Label = ({ x, y, children, size = 11, bold, anchor, fill = INK }: { x: number; y: number; children: string; size?: number; bold?: boolean; anchor?: "middle" | "end"; fill?: string }) => (
  <text x={x} y={y} fontSize={size} fontWeight={bold ? 600 : 400} textAnchor={anchor} fill={fill}>
    {children}
  </text>
);

/** The game's icon, as in public/icon.svg. */
const Icon = ({ x, y, size }: { x: number; y: number; size: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 64})`}>
    <rect width="64" height="64" rx="14" fill={PAGE} stroke={GREY} strokeWidth="1.5" />
    <path d="M32 10C42 24 50 32 50 41A18 17 0 0 1 14 41C14 32 22 24 32 10Z" fill={SAND} stroke={PALE} strokeWidth="3" strokeLinejoin="round" />
  </g>
);

/** The other lines of a menu: there, but not what to look for. */
const Bar = ({ x, y, w, fill = GREY }: { x: number; y: number; w: number; fill?: string }) => <rect x={x} y={y} width={w} height="5" rx="2.5" fill={fill} />;

/** iPhone's Share sign: an arrow up out of a box. */
const ShareIcon = ({ x, y }: { x: number; y: number }) => (
  <path transform={`translate(${x} ${y})`} d="M3.5 4.5H1.5v8h9v-8h-2M6 8.5v-8M3.5 3L6 .5 8.5 3" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
);

/** The game as it shows on the phone: a few regions of its map, some held by a faction. */
const REGIONS = ["30,92 70,62 112,76 100,122 55,132", "112,76 160,70 181,110 140,136 100,122", "55,132 100,122 140,136 131,182 80,192 44,166", "140,136 181,110 186,166 131,182"];
const Regions = ({ theme }: { theme: Theme }) => (
  <g stroke={PALE} strokeWidth="1.5" strokeLinejoin="round">
    {REGIONS.map((points, i) => (
      <polygon key={i} points={points} fill={i < FACTIONS.length ? theme.factions[FACTIONS[i]].color : "var(--night-high)"} />
    ))}
  </g>
);

function Picture({ theme, phone, step, index }: { theme: Theme; phone: Phone; step: Step; index: number }) {
  const clip = React.useId();
  const on = (...scenes: Scene[]) => (scenes.includes(step.scene) ? "ah-layer ah-on" : "ah-layer");
  const ios = phone === "ios";
  const title = theme.title;
  return (
    <svg className="ah-phone" viewBox="0 0 200 300" aria-hidden="true">
      <clipPath id={clip}>
        <rect x="6" y="6" width="188" height="288" rx="20" />
      </clipPath>
      <rect x="1.5" y="1.5" width="197" height="297" rx="24" fill={GREY} />
      <g clipPath={`url(#${clip})`}>
        <rect width="200" height="300" fill={PAGE} />

        {/* the page in the browser */}
        <g transform={ios ? "translate(0 40)" : "translate(0 78)"}>
          <Label x={100} y={30} size={17} bold anchor="middle" fill={PALE}>
            {title}
          </Label>
          <Bar x={40} y={44} w={120} fill="var(--night-high)" />
          <Bar x={52} y={56} w={96} fill="var(--night-high)" />
          <rect x="40" y="78" width="120" height="24" rx="3" fill={SAND} />
          <Label x={100} y={94} bold anchor="middle">
            Start the game
          </Label>
        </g>
        {ios ? (
          <g>
            <rect x="14" y="260" width="26" height="26" rx="13" fill={PAPER} />
            <path d="M29 268l-5 5 5 5" fill="none" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
            <rect x="46" y="260" width="109" height="26" rx="13" fill={PAPER} />
            <Label x={100} y={276.5} size={10} anchor="middle">
              {title}
            </Label>
            <rect x="161" y="260" width="26" height="26" rx="13" fill={PAPER} />
            {[168, 174, 180].map((x) => (
              <circle key={x} cx={x} cy="273" r="1.7" fill={INK} />
            ))}
          </g>
        ) : (
          <g>
            <rect width="200" height="54" fill={PAPER} />
            <rect x="16" y="25" width="150" height="24" rx="12" fill="none" stroke={GREY} />
            <Label x={30} y={40.5} size={10}>
              {title}
            </Label>
            {[31, 37, 43].map((y) => (
              <circle key={y} cx="181" cy={y} r="1.7" fill={INK} />
            ))}
          </g>
        )}

        {/* the browser's menu */}
        <g className={on("menu")}>
          {ios ? (
            <g>
              <rect x="64" y="142" width="124" height="112" rx="14" fill={PAPER} stroke={GREY} />
              <ShareIcon x={76} y={153} />
              <Label x={98} y={164} size={12} bold>
                Share
              </Label>
              <Bar x={98} y={185} w={70} />
              <Bar x={98} y={208} w={54} />
              <Bar x={98} y={231} w={62} />
            </g>
          ) : (
            <g>
              <rect x="42" y="30" width="148" height="164" rx="8" fill={PAPER} stroke={GREY} />
              <Bar x={54} y={46} w={56} />
              <Bar x={54} y={70} w={80} />
              <Bar x={54} y={94} w={64} />
              <Label x={54} y={131} size={10} bold>
                Install and create shortcut
              </Label>
              <Bar x={54} y={152} w={72} />
              <Bar x={54} y={174} w={50} />
            </g>
          )}
        </g>

        {/* iPhone's share sheet */}
        {ios && (
          <g className={`${on("sheet")} ah-rise`}>
            <rect x="6" y="90" width="188" height="230" rx="16" fill={PAPER} stroke={GREY} />
            <Icon x={18} y={102} size={28} />
            <Label x={54} y={120} size={12} bold>
              {title}
            </Label>
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={36 + i * 43} cy="158" r="14" fill={GREY} />
            ))}
            <Bar x={22} y={190} w={74} />
            <Bar x={22} y={212} w={92} />
            <rect x="14" y="235" width="172" height="28" rx="8" fill={PALE} stroke={GREY} />
            <rect x="22" y="243" width="12" height="12" rx="3" fill="none" stroke={INK} strokeWidth="1.2" />
            <path d="M28 246v6m-3-3h6" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
            <Label x={42} y={253} size={12} bold>
              Add to Home Screen
            </Label>
            <Bar x={22} y={274} w={66} />
          </g>
        )}

        {/* the last question */}
        <g className={`${on("confirm")} ah-rise`}>
          {ios ? (
            <g>
              <rect x="6" y="104" width="188" height="216" rx="16" fill={PAPER} stroke={GREY} />
              <Label x={20} y={126} bold>
                Add to Home Screen
              </Label>
              <rect x="150" y="111" width="36" height="22" rx="11" fill={INK} />
              <Label x={168} y={126} bold anchor="middle" fill={PAPER}>
                Add
              </Label>
              <Icon x={20} y={148} size={36} />
              <Label x={66} y={170} size={12}>
                {title}
              </Label>
              <rect x="14" y="202" width="172" height="32" rx="8" fill={PALE} stroke={GREY} />
              <Label x={24} y={221.5}>
                Open as Web App
              </Label>
              <rect x="150" y="209" width="28" height="18" rx="9" fill={INK} />
              <circle cx="169" cy="218" r="7" fill={PAPER} />
            </g>
          ) : (
            <g>
              <rect x="6" y="6" width="188" height="288" fill={PAGE} opacity="0.6" />
              <rect x="20" y="100" width="160" height="112" rx="14" fill={PAPER} />
              <Label x={34} y={122} size={13} bold>
                Install app
              </Label>
              <Icon x={34} y={134} size={32} />
              <Label x={74} y={154} size={10}>
                {title}
              </Label>
              <Label x={92} y={198} anchor="middle">
                Cancel
              </Label>
              <rect x="126" y="183" width="48" height="22" rx="11" fill={INK} />
              <Label x={150} y={197.5} bold anchor="middle" fill={PAPER}>
                Install
              </Label>
            </g>
          )}
        </g>

        {/* the Home Screen, and the app that opens from it */}
        <g className={on("app")}>
          <rect width="200" height="300" fill="var(--night-high)" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i === 3 ? null : <rect key={i} x={30 + (i % 3) * 52} y={50 + Math.floor(i / 3) * 56} width="36" height="36" rx="8" fill={PAPER} opacity="0.35" />))}
          <Icon x={30} y={106} size={36} />
          {step.scene === "app" && (
            <g key={index} className="ah-open">
              <rect width="200" height="300" fill={PAGE} />
              <Bar x={20} y={30} w={90} fill="var(--night-high)" />
              <Regions theme={theme} />
              {[0, 1, 2, 3].map((i) => (
                <rect key={i} x={20 + i * 41} y="236" width="36" height="70" rx="4" fill={PAPER} />
              ))}
            </g>
          )}
        </g>

        {/* the finger */}
        <g className={step.scene === "app" ? "ah-finger ah-finger-last" : "ah-finger"} style={{ transform: `translate(${step.tap[0]}px, ${step.tap[1]}px)` }}>
          <g key={index} className="ah-press">
            <circle r="15" fill={SAND} fillOpacity="0.3" stroke={SAND} strokeWidth="2.5" />
          </g>
        </g>
      </g>
    </svg>
  );
}

const lessMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function AddToHome({ theme }: { theme: Theme }) {
  const [phone, setPhone] = React.useState<Phone>(() => (isAndroid() ? "android" : "ios"));
  const [at, setAt] = React.useState(0);
  // Who asked for less motion steps through it by hand.
  const [playing, setPlaying] = React.useState(() => !lessMotion());
  const canInstall = React.useSyncExternalStore(installPrompt.subscribe, installPrompt.ready, () => false);
  const steps = React.useMemo(() => stepsOf(theme.title), [theme])[phone];
  const last = at === steps.length - 1;
  React.useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt(last ? 0 : at + 1), last ? LAST_MS : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, at, last, phone]);
  const pick = (p: Phone) => {
    setPhone(p);
    setAt(0);
  };
  return (
    <div className="ah">
      <p>As an app the game has the whole screen: no browser bars, more room for the map.</p>
      {canInstall && !isIos() && (
        <button className="btn btn-main" onClick={() => void installPrompt.ask()} data-install>
          Install {theme.title} now
        </button>
      )}
      <div className="seg" role="radiogroup" aria-label="Your phone">
        <button role="radio" aria-checked={phone === "ios"} className={phone === "ios" ? "seg-on" : ""} onClick={() => pick("ios")}>
          iPhone, iPad
        </button>
        <button role="radio" aria-checked={phone === "android"} className={phone === "android" ? "seg-on" : ""} onClick={() => pick("android")}>
          Android
        </button>
      </div>
      <div className="ah-show">
        <div className="ah-view">
          <Picture key={phone} theme={theme} phone={phone} step={steps[at]} index={at} />
          <button className="btn" onClick={() => setPlaying(!playing)}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
        <ol className="ah-steps">
          {steps.map((s, i) => (
            <li key={i}>
              <button
                aria-current={i === at ? "step" : undefined}
                onClick={() => {
                  setAt(i);
                  setPlaying(false);
                }}
              >
                <span className="ah-num">{i + 1}</span>
                <span>
                  {s.text}
                  {s.more && <small>{s.more}</small>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {phone === "ios" && <p className="note">The app keeps its own game, apart from the one in Safari: finish a game there first.</p>}
    </div>
  );
}
