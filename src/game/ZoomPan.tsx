import * as React from "react";
import { Sign } from "./pieces";

const MAX = 5;
/** A place that is brought near may come nearer than that, on a small screen, until a finger fits. */
const NEAR = 9;
/** What is brought near takes at most this part of the box: the rest is table, to tap beside it. */
const BESIDE = 0.8;
/** What is brought nearer is at least this large on the screen: a finger's width. */
const FINGER = 44;

/**
 * For what lies in the box: bring a place nearer, and put the view back as it was.
 * `to` takes the place and the size of a thing there and the room round it that stays in view with
 * the table beside it, as parts of the content's width and height, and what to do when the whole
 * map is asked for with the button instead.
 */
export const ZoomTo = React.createContext<{ to: (x: number, y: number, size: number, room: [number, number], left?: () => void) => void; back: () => void } | null>(null);

/**
 * A box whose content can be dragged and zoomed: a finger or the mouse drags,
 * two fingers or the wheel zoom. A drag is no tap: what lies under it is not
 * clicked.
 */
export function ZoomPan({ aspect, children }: { aspect: number; children: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  const layer = React.useRef<HTMLDivElement>(null);
  /** The box, the content at zoom 1 (as large as fits), and the view: zoom k, with the content's corner at x, y. */
  const size = React.useRef({ w: 1, h: 1, cw: 1, ch: 1 });
  const view = React.useRef({ k: 1, x: 0, y: 0 });
  const pointers = React.useRef(new Map<number, { x: number; y: number }>());
  const dragged = React.useRef(false);
  const travel = React.useRef(0);
  const settle = React.useRef(0);
  const [whole, setWhole] = React.useState(true);
  /** The view before a place was brought nearer. */
  const away = React.useRef<{ k: number; x: number; y: number } | null>(null);

  const apply = React.useCallback((moving = false) => {
    const { w, h, cw, ch } = size.current;
    const v = view.current;
    v.k = Math.min(away.current ? NEAR : MAX, Math.max(1, v.k));
    const fit = (box: number, content: number, at: number) => (content <= box ? (box - content) / 2 : Math.min(0, Math.max(box - content, at)));
    v.x = fit(w, cw * v.k, v.x);
    v.y = fit(h, ch * v.k, v.y);
    const el = layer.current;
    if (!el) return;
    el.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`;
    // While it moves the picture is only shifted; once it rests it is drawn sharp again.
    if (moving) {
      el.style.willChange = "transform";
      clearTimeout(settle.current);
      settle.current = window.setTimeout(() => (el.style.willChange = ""), 250);
    }
    setWhole(v.k < 1.02);
  }, []);

  React.useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight];
      const cw = Math.min(w, h * aspect);
      size.current = { w, h, cw, ch: cw / aspect };
      layer.current!.style.width = `${cw}px`;
      layer.current!.style.height = `${cw / aspect}px`;
      apply();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [aspect, apply]);

  const zoomAt = React.useCallback(
    (px: number, py: number, factor: number) => {
      const v = view.current;
      const k = Math.min(MAX, Math.max(1, v.k * factor));
      v.x = px - ((px - v.x) * k) / v.k;
      v.y = py - ((py - v.y) * k) / v.k;
      v.k = k;
      apply(true);
    },
    [apply],
  );

  React.useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const glide = () => {
    const el = layer.current;
    if (!el) return;
    el.classList.add("zoom-glide");
    clearTimeout(gliding.current);
    gliding.current = window.setTimeout(() => el.classList.remove("zoom-glide"), 600);
  };
  const gliding = React.useRef(0);
  const leave = React.useRef<(() => void) | undefined>(undefined);
  const zoomTo = React.useMemo(
    () => ({
      to: (x: number, y: number, part: number, room: [number, number], left?: () => void) => {
        leave.current = left;
        const { w, h, cw, ch } = size.current;
        away.current ??= { ...view.current };
        // As near as a finger needs, and no nearer than leaves table to tap beside it.
        const fits = Math.min((BESIDE * w) / (room[0] * cw), (BESIDE * h) / (room[1] * ch));
        const k = Math.min(NEAR, Math.max(view.current.k, Math.min(FINGER / (part * cw), fits)));
        view.current = { k, x: w / 2 - x * cw * k, y: h / 2 - y * ch * k };
        glide();
        apply();
      },
      back: () => {
        if (!away.current) return;
        view.current = away.current;
        away.current = null;
        glide();
        apply();
      },
    }),
    [apply],
  );

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest(".zoom-tools")) return;
    if (!pointers.current.size) {
      dragged.current = false;
      travel.current = 0;
    }
    pointers.current.set(e.pointerId, at(e));
  };
  const onMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = at(e);
    const all = pointers.current;
    if (all.size === 1) {
      travel.current += Math.hypot(now.x - before.x, now.y - before.y);
      if (travel.current > 8) {
        if (!dragged.current) box.current!.setPointerCapture(e.pointerId);
        dragged.current = true;
        view.current.x += now.x - before.x;
        view.current.y += now.y - before.y;
        apply(true);
      }
      // Until it is a drag, the finger's first place is kept: the map does not jump when it becomes one.
      if (dragged.current) all.set(e.pointerId, now);
    } else if (all.size === 2) {
      const other = [...all].find(([id]) => id !== e.pointerId)![1];
      const spread = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y);
      dragged.current = true;
      view.current.x += (now.x - before.x) / 2;
      view.current.y += (now.y - before.y) / 2;
      zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, spread(now) / Math.max(1, spread(before)));
      all.set(e.pointerId, now);
    }
  };
  const onUp = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);
  const step = (factor: number) => zoomAt(size.current.w / 2, size.current.h / 2, factor);

  return (
    <div
      className="zoom-box"
      ref={box}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClickCapture={(e) => {
        if (dragged.current && !(e.target as Element).closest(".zoom-tools")) e.stopPropagation();
        dragged.current = false;
      }}
    >
      <div className="zoom-layer" ref={layer}>
        <ZoomTo.Provider value={zoomTo}>{children}</ZoomTo.Provider>
      </div>
      <div className="zoom-tools">
        <button className="btn btn-icon" onClick={() => step(1.5)} aria-label="Zoom in">
          <Sign name="plus" />
        </button>
        <button className="btn btn-icon" onClick={() => step(1 / 1.5)} aria-label="Zoom out" disabled={whole}>
          <Sign name="minus" />
        </button>
        <button
          className="btn btn-icon"
          onClick={() => {
            // A place that was brought near is let go of too.
            away.current = null;
            leave.current?.();
            view.current = { k: 1, x: 0, y: 0 };
            apply(true);
          }}
          aria-label="Show the whole map"
          disabled={whole}
        >
          <Sign name="whole" />
        </button>
      </div>
    </div>
  );
}
