// On a computer the trial version can be seen at the size of a phone: the game
// stands in a frame of that size, so it lays itself out as on that phone.
//
//   ?view=mini            iPhone 13 mini
//   ?view=iphone          the latest ordinary iPhone
//
// The sizes are those of screens.json, which the screenshots use too.

import * as React from "react";
import SCREENS from "./screens.json";

type Screen = { name?: string; width: number; height: number };
const PHONES = Object.entries(SCREENS as Record<string, Screen>).filter(([, s]) => s.name);
const HEAD = 56;

/** The address of the game alone, as the frame opens it. */
const alone = () => {
  const to = new URLSearchParams(location.search);
  to.delete("view");
  to.set("alone", "1");
  return `${location.pathname}?${to}`;
};

export function Views({ first, children }: { first: string | null; children: React.ReactNode }) {
  const [view, setView] = React.useState(PHONES.some(([id]) => id === first) ? first : null);
  const [room, setRoom] = React.useState(() => [innerWidth, innerHeight]);
  React.useEffect(() => {
    const measure = () => setRoom([innerWidth, innerHeight]);
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, []);
  // A phone itself, or a window as small as one, has no room for a phone inside it.
  if (room[0] < 720 || room[1] < 560) return <>{children}</>;
  const screen = view ? (SCREENS as Record<string, Screen>)[view] : null;
  // A phone taller than the window is shown smaller, whole.
  const scale = screen ? Math.min(1, (room[1] - HEAD - 24) / screen.height) : 1;
  return (
    <div className="views">
      <nav className="seg views-bar" aria-label="The screen to try it on">
        <button className={view ? "" : "seg-on"} onClick={() => setView(null)} data-view="whole">
          This screen
        </button>
        {PHONES.map(([id, s]) => (
          <button key={id} className={view === id ? "seg-on" : ""} onClick={() => setView(id)} data-view={id}>
            {s.name}
          </button>
        ))}
      </nav>
      {screen ? (
        <div className="views-room">
          <div className="views-fit" style={{ width: screen.width * scale, height: screen.height * scale }}>
            <iframe key={view} className="views-phone" title={screen.name} src={alone()} style={{ width: screen.width, height: screen.height, transform: `scale(${scale})` }} />
          </div>
        </div>
      ) : (
        <div className="views-whole">{children}</div>
      )}
    </div>
  );
}
