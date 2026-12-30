import * as React from "react";
import { isStandalone } from "./device";
import { Modal } from "./Modal";
import { PushState, disablePush, enablePush, onlineAvailable, playerName, pushState, storePlayerName, testPush } from "./online";
import { Sign, SignName } from "./pieces";
import { loadSettings, storeSettings } from "./settings";
import { THEMES, themeOf } from "./themes/themes";

/** A setting: its sign and name on the left and the choice on the right, with one sentence where the name does not say enough. */
function Setting({ sign, name, note, children }: { sign: SignName; name: string; note?: string | null; children: React.ReactNode }) {
  return (
    <div className="setting">
      <Sign name={sign} />
      <span className="setting-name">{name}</span>
      {children}
      {note && <p className="note">{note}</p>}
    </div>
  );
}

const PUSH_TEXT: Record<Exclude<PushState, "unsupported">, string> = {
  on: "This device tells you when it is your turn.",
  off: "This device can tell you when it is your turn.",
  install: "An iPhone can tell you when it is your turn once the game is on its Home Screen.",
  denied: "The browser blocks notifications for this site: allow them in its settings first.",
};

/** Notifications for this device, on or off. */
function Notify() {
  const [state, setState] = React.useState(pushState);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  if (state === "unsupported") return null;
  const turn = (on: boolean) => {
    setBusy(true);
    setError(null);
    (on ? enablePush() : disablePush()).catch((e) => setError(e instanceof Error ? e.message : "Something went wrong.")).finally(() => (setState(pushState()), setBusy(false)));
  };
  // A test tells whether a notification reaches this device at all, and if not, who refused it.
  const test = () => {
    setBusy(true);
    setError(null);
    testPush()
      .then((status) => setError(status >= 200 && status < 300 ? "Sent: it shows within a few seconds, also with the game closed." : status ? `This device's notification service refused it (${status}).` : "Notifications are not set up on the server yet."))
      .catch((e) => setError(e instanceof Error ? e.message : "Something went wrong."))
      .finally(() => setBusy(false));
  };
  const can = state === "on" || state === "off";
  return (
    <div data-notify={state}>
      <Setting sign="bell" name="Notifications" note={error ?? PUSH_TEXT[state]}>
        {can && (
          <div className="seg seg-small" role="radiogroup" aria-label="Notifications">
            {[true, false].map((on) => (
              <button key={String(on)} role="radio" aria-checked={(state === "on") === on} className={(state === "on") === on ? "seg-on" : ""} disabled={busy} onClick={() => (state === "on") !== on && turn(on)} {...(on ? { "data-notify-turn": "" } : {})}>
                {on ? "On" : "Off"}
              </button>
            ))}
          </div>
        )}
        {state === "on" && (
          <button className="btn" disabled={busy} onClick={test} data-notify-test>
            Test
          </button>
        )}
      </Setting>
    </div>
  );
}

/** Settings: what the player sets on this device, for every game. */
export function Settings({ onInstall, onNews, onClose }: { onInstall: () => void; onNews: () => void; onClose: () => void }) {
  const [settings, setSettings] = React.useState(loadSettings);
  const [name, setName] = React.useState(playerName);
  const set = (next: typeof settings) => (setSettings(next), storeSettings(next));
  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="settings" data-settings-page>
        <Setting sign="motion" name="Animations" note="Followers and cards are seen moving.">
          <div className="seg seg-small" role="radiogroup" aria-label="Animations">
            {[true, false].map((on) => (
              <button key={String(on)} role="radio" aria-checked={settings.animations === on} className={settings.animations === on ? "seg-on" : ""} onClick={() => set({ ...settings, animations: on })} data-animations={on ? "on" : "off"}>
                {on ? "On" : "Off"}
              </button>
            ))}
          </div>
        </Setting>
        <Setting sign="world" name="Theme" note="What the game and everything in it is called. The rules are the same.">
          <div className="seg seg-small" role="radiogroup" aria-label="Theme">
            {THEMES.map((t) => {
              const on = themeOf(settings.theme) === t;
              return (
                <button key={t.id} role="radio" aria-checked={on} className={on ? "seg-on" : ""} onClick={() => set({ ...settings, theme: t.id })} data-theme={t.id}>
                  {t.world}
                </button>
              );
            })}
          </div>
        </Setting>
        {onlineAvailable() && (
          <>
            <Setting sign="person" name="Your name" note="What the others see online.">
              <input value={name} maxLength={16} placeholder="Name" aria-label="Your name" onChange={(e) => (setName(e.target.value), storePlayerName(e.target.value))} />
            </Setting>
            <Notify />
          </>
        )}
        <Setting sign="log" name="What's new" note="What the last updates brought.">
          <button className="btn" onClick={onNews} data-whats-new>
            Read
          </button>
        </Setting>
        {!isStandalone() && (
          <Setting sign="install" name="Home Screen" note="The game opens as an app, without the bars of the browser.">
            <button className="btn" onClick={onInstall}>
              Show how
            </button>
          </Setting>
        )}
      </div>
    </Modal>
  );
}
