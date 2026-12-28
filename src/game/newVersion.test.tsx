// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NewVersion } from "./NewVersion";
import { ASK_AGAIN, LOOK_AGAIN, LOOK_EVERY, newerVersion, restartUrl, tidyAddress } from "./versionCheck";

const page = (hash: string) => `<!DOCTYPE html><html><head><script type="module" crossorigin src="/assets/index-${hash}.js"></script>
<link rel="stylesheet" crossorigin href="/assets/index-${hash}.css"><link rel="icon" href="/icon.svg?v=${hash}"></head><body></body></html>`;

let online: () => Response;
let root: HTMLDivElement;
let app: Root;
const restart = vi.fn();
const notice = () => root.querySelector("[role=alertdialog]");
const press = (text: string) => act(async () => [...root.querySelectorAll("button")].find((b) => b.textContent === text)!.click());
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  restart.mockClear();
  online = () => new Response(page("old"));
  vi.stubGlobal("fetch", vi.fn(async () => online()));
  document.head.innerHTML = new DOMParser().parseFromString(page("old"), "text/html").head.innerHTML.replace("module", "text/plain");
  root = document.body.appendChild(document.createElement("div"));
  app = createRoot(root);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
  document.head.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const open = () => act(async () => app.render(<NewVersion restart={restart} />));

describe("looking for a newer version", () => {
  it("finds one when the site's page names code this page does not have", async () => {
    expect(await newerVersion()).toBeNull();
    online = () => new Response(page("new"));
    expect(await newerVersion()).toContain("index-new.js");
  });

  it("is not misled by files loaded along the way, an error, another page or no connection", async () => {
    document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="/assets/rules-x.css">');
    expect(await newerVersion()).toBeNull();
    online = () => new Response(page("new"), { status: 503 });
    expect(await newerVersion()).toBeNull();
    online = () => new Response("<p>Log in to this wifi</p>");
    expect(await newerVersion()).toBeNull();
    online = () => {
      throw new TypeError("offline");
    };
    expect(await newerVersion()).toBeNull();
  });
});

describe("the notice of a new version", () => {
  it("shows when the player comes back to an app left open, and restarts it", async () => {
    await open();
    expect(notice()).toBeNull();
    online = () => new Response(page("new"));
    await pass(LOOK_AGAIN);
    await comeBack();
    expect(notice()).not.toBeNull();
    await press("Restart now");
    expect(restart).toHaveBeenCalledOnce();
  });

  it("shows by itself while the app stays on screen", async () => {
    await open();
    online = () => new Response(page("new"));
    await pass(LOOK_EVERY);
    expect(notice()).not.toBeNull();
  });

  it("stays away for a while after Later, but not for a yet newer version", async () => {
    online = () => new Response(page("new"));
    await open();
    await press("Later");
    await pass(LOOK_EVERY * 2);
    expect(notice()).toBeNull();
    online = () => new Response(page("newer"));
    await pass(LOOK_EVERY);
    expect(notice()).not.toBeNull();
    await press("Later");
    await pass(ASK_AGAIN + LOOK_EVERY);
    expect(notice()).not.toBeNull();
  });
});

describe("the restart", () => {
  it("loads the page past the cache, and the address is as it was afterwards", () => {
    const url = restartUrl();
    expect(new URLSearchParams(url.split("?")[1]).get("fresh")).toBeTruthy();
    history.replaceState(null, "", url);
    tidyAddress();
    expect(location.search).toBe("");
  });
});
