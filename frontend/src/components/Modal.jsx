import { useEffect, useRef } from "react";

// A native <dialog>; the error is shown inside because the page banner is hidden behind it
export default function Modal({ title, error, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);

  return (
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose}>
      <div className="modal-header">
        <h3>{title}</h3>
        <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>×</button>
      </div>
      {error && <p className="banner banner-error">{error}</p>}
      {children}
    </dialog>
  );
}
