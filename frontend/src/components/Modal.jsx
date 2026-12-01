import { useEffect, useRef } from "react";

// `error` is shown inside the dialog because the page banner is hidden behind it.
export default function Modal({ title, error, onClose, children }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose}>
      <div className="modal-header">
        <h3>{title}</h3>
        <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>×</button>
      </div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {children}
    </dialog>
  );
}
