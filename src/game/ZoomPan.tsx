import * as React from "react";
import { Sign } from "./pieces";

const MAX = 5;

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

  const apply = React.useCallback((moving = false) => {
    const { w, h, cw, ch } = size.current;
    const v = view.current;
    v.k = Math.min(MAX, Math.max(1, v.k));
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
        {children}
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
