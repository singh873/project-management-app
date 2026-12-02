import { createContext, useContext } from "react";

export const ToastContext = createContext(() => {});

// Returns toast(message, type = "success"). Used for success feedback after create, update and delete.
export function useToast() {
  return useContext(ToastContext);
}
