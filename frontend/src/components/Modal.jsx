import { useEffect, useRef } from "react";

// `error` is shown inside the dialog because the page banner is hidden behind it.
// While `busy`, Escape and the close button do nothing, so a running request is not abandoned.
export default function Modal({ title, error, busy = false, onClose, children }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={(e) => busy && e.preventDefault()}
      onClose={onClose}
    >
      <div className="modal-header">
        <h3>{title}</h3>
        <button type="button" className="btn-icon" aria-label="Close" disabled={busy} onClick={onClose}>×</button>
      </div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {children}
    </dialog>
  );
}
