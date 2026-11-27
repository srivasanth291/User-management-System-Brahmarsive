import { useCallback, useEffect, useRef, useState } from "react";
import { registerConfirmHandler } from "./confirm";
import { useModalAccessibility } from "./useModalAccessibility";
import "./ui.css";

export default function ConfirmDialogHost() {
  const [queue, setQueue] = useState([]);
  const resolverRef = useRef(null);
  const dialogRef = useRef(null);
  const current = queue[0] || null;

  useEffect(() => {
    return registerConfirmHandler((options) => {
      return new Promise((resolve) => {
        setQueue((previous) => [...previous, { ...options, resolve }]);
      });
    });
  }, []);

  const settle = useCallback((accepted) => {
    setQueue((previous) => {
      const [active, ...rest] = previous;
      if (active) {
        resolverRef.current = () => active.resolve(accepted);
      }
      return rest;
    });
  }, []);

  useEffect(() => {
    if (resolverRef.current) {
      const fn = resolverRef.current;
      resolverRef.current = null;
      fn();
    }
  });

  useModalAccessibility(Boolean(current), () => settle(false), dialogRef);

  if (!current) return null;

  const {
    title = "Confirm Action",
    message = "Are you sure?",
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    tone = "primary",
  } = current;

  return (
    <div
      className="sh-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) settle(false);
      }}
    >
      <div
        ref={dialogRef}
        className="sh-confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sh-confirm-title"
        aria-describedby="sh-confirm-message"
        tabIndex={-1}
      >
        <h2 id="sh-confirm-title">{title}</h2>
        <p id="sh-confirm-message">{message}</p>
        <div className="sh-confirm-actions">
          <button
            type="button"
            className="sh-btn-secondary"
            onClick={() => settle(false)}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={tone === "danger" ? "sh-btn-danger" : "sh-btn-primary"}
            onClick={() => settle(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
