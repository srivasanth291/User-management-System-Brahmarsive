import { useEffect, useState } from "react";
import { subscribeNotifications } from "./notify";
import "./ui.css";

export default function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const timers = new Map();
    const unsubscribe = subscribeNotifications((item) => {
      setToasts((previous) => [...previous.slice(-4), item]);
      const timer = window.setTimeout(() => {
        setToasts((previous) => previous.filter((toast) => toast.id !== item.id));
        timers.delete(item.id);
      }, 4500);
      timers.set(item.id, timer);
    });
    return () => {
      unsubscribe();
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="sh-toast-stack" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`sh-toast sh-toast-${toast.type}`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          <span className="sh-toast-text">{toast.message}</span>
          <button
            type="button"
            className="sh-toast-close"
            onClick={() => setToasts((previous) => previous.filter((item) => item.id !== toast.id))}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
