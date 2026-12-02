import { useCallback, useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog";

// const [confirm, confirmDialog] = useConfirm();
// confirm({ title, message, confirmLabel, action: async () => { ... } });
// Render {confirmDialog} somewhere in the page.
export default function useConfirm() {
  const [request, setRequest] = useState(null);
  const confirm = useCallback((options) => setRequest(options), []);
  const dialog = request && <ConfirmDialog {...request} onClose={() => setRequest(null)} />;
  return [confirm, dialog];
}
