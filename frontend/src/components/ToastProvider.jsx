import { useCallback, useRef, useState } from "react";
import { ToastContext } from "./toast-context";

const DURATION_MS = 4000;
const MAX_VISIBLE = 3; // older toasts are dropped when many actions happen quickly

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const toast = useCallback((message, type = "success") => {
    const id = ++nextId.current;
    setToasts((all) => [...all, { id, message, type }].slice(-MAX_VISIBLE));
    setTimeout(() => dismiss(id), DURATION_MS);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <span>{t.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)}>×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
