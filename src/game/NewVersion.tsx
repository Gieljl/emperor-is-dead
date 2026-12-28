// The notice that a new version is out, with a button that restarts the app into it. At the start and during a game.

import * as React from "react";
import { ASK_AGAIN, LOOK_AGAIN, LOOK_EVERY, newerVersion, restartUrl } from "./versionCheck";

export function NewVersion({ restart = () => window.location.replace(restartUrl()) }: { restart?: () => void }) {
  const [version, setVersion] = React.useState<string | null>(null);
  const [restarting, setRestarting] = React.useState(false);
  const later = React.useRef<{ version: string; at: number } | null>(null);

  React.useEffect(() => {
    let gone = false;
    let last = -Infinity;
    const look = async () => {
      if (document.visibilityState === "hidden" || Date.now() - last < LOOK_AGAIN) return;
      last = Date.now();
      const found = await newerVersion();
      if (gone || !found) return;
      const put = later.current;
      if (put && put.version === found && Date.now() - put.at < ASK_AGAIN) return;
      setVersion(found);
    };
    void look();
    const timer = window.setInterval(look, LOOK_EVERY);
    // Back in the app, from the background or by the browser's Back button.
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    window.addEventListener("online", look);
    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pageshow", look);
      window.removeEventListener("online", look);
    };
  }, []);

  if (!version) return null;
  return (
    <div className="notice" role="alertdialog" aria-labelledby="notice-title" aria-describedby="notice-text">
      <h2 id="notice-title">A new version is ready</h2>
      <p id="notice-text">Restart the app to load it. Your game is kept.</p>
      <div className="row">
        <button
          className="btn"
          onClick={() => {
            later.current = { version, at: Date.now() };
            setVersion(null);
          }}
        >
          Later
        </button>
        <button
          className="btn btn-main"
          disabled={restarting}
          data-restart
          onClick={() => {
            setRestarting(true);
            restart();
          }}
        >
          {restarting ? "Restarting…" : "Restart now"}
        </button>
      </div>
    </div>
  );
}
