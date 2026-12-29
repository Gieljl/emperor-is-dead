// Several proposals in one trial version: a button over the game goes from one to the next.
//
//   &choose=held-look:glow=Gloed,edge=Rand,spot=Lichtvlek
//
// The name before the colon is set on the page (data-held-look="glow"), and the
// styles or the game look at it. The words behind each = are what the button says.
// What is chosen goes into src/ afterwards, and the others leave the branch.

import * as React from "react";

export function Proposals({ asked }: { asked: string | null }) {
  const [name, list] = (asked ?? "").split(":");
  const options = (list ?? "").split(",").filter(Boolean).map((o) => o.split("="));
  const [at, setAt] = React.useState(0);
  const id = options[at]?.[0];
  React.useEffect(() => {
    if (id) document.documentElement.setAttribute(`data-${name}`, id);
  }, [name, id]);
  if (!options.length) return null;
  return (
    <button className="btn proposals" onClick={() => setAt((at + 1) % options.length)} data-proposal={id}>
      {options[at][1] ?? id}
      <small>
        {at + 1} van {options.length}
      </small>
    </button>
  );
}
