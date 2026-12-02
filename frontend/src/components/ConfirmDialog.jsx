import { useState } from "react";
import formatError from "../utils/formatError";
import Modal from "./Modal";
import { Button } from "./Spinner";

// Asks before a destructive action, then runs it. The dialog stays open with a spinner while the
// action runs, and shows the error inside if it fails.
export default function ConfirmDialog({ title, message, confirmLabel = "Delete", action, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await action();
      onClose();
    } catch (err) {
      setError(formatError(err, "Something went wrong"));
      setBusy(false);
    }
  };

  return (
    <Modal title={title} error={error} busy={busy} onClose={onClose}>
      <p className="confirm-message">{message}</p>
      <div className="form-actions">
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <Button className="btn btn-danger" loading={busy} onClick={run} autoFocus>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
