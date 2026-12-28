import * as React from "react";
import { Sign } from "./pieces";

/** A popup stops the game: the title on the left, the cross on the right. */
export function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  React.useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className={wide ? "popup popup-wide" : "popup"} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="popup-head">
          <h2>{title}</h2>
          {onClose && (
            <button className="btn btn-icon" onClick={onClose} aria-label="Close">
              <Sign name="close" />
            </button>
          )}
        </header>
        <div className="popup-body">{children}</div>
      </div>
    </div>
  );
}
