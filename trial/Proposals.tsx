// Several proposals for one thing in one trial version: a choice above the game
// switches between them while the game goes on.
//
//   ?proposals=piles:numbers,fan,words     sets data-piles on the page to the chosen one
//   &names=Number on the card,Fan and pile,In words
//
// The game reads the attribute where the proposals differ, and hears "proposal"
// on the window when another is chosen.

import * as React from "react";

export function Proposals({ asked, names, children }: { asked: string | null; names: string | null; children: React.ReactNode }) {
  const [what, list] = (asked ?? "").split(":");
  const all = (list ?? "").split(",").filter(Boolean);
  const [on, setOn] = React.useState(all[0]);
  React.useLayoutEffect(() => {
    if (!on) return;
    document.documentElement.dataset[what] = on;
    dispatchEvent(new Event("proposal"));
  }, [what, on]);
  if (all.length < 2) return <>{children}</>;
  const called = (names ?? "").split(",");
  return (
    <div className="views">
      <nav className="seg proposals" aria-label="The proposal to try">
        {all.map((id, i) => (
          <button key={id} className={on === id ? "seg-on" : ""} onClick={() => setOn(id)} data-proposal={id}>
            {called[i] || id}
          </button>
        ))}
      </nav>
      <div className="views-whole">{children}</div>
    </div>
  );
}
