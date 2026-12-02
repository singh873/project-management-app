// Client-side checks, shown under each field before anything is sent. The backend checks again.

export function required(value, label) {
  return value.trim() ? "" : `${label} is required`;
}

export function maxLength(value, max, label) {
  return value.trim().length > max ? `${label} must be at most ${max} characters` : "";
}

export function email(value) {
  if (!value.trim()) return "Email is required";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? "" : "Enter a valid email address";
}

export function password(value) {
  if (!value) return "Password is required";
  return new TextEncoder().encode(value).length > 72 ? "Password must be at most 72 bytes" : "";
}

// Returns only the fields that have an error
export function collectErrors(checks) {
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message));
}

// Props for an input with an optional error message below it
export function fieldProps(id, error) {
  return { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
}
