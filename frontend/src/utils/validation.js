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

// Must match MIN_PASSWORD_LENGTH in backend/app/schemas/user.py
export const MIN_PASSWORD_LENGTH = 8;

export function password(value) {
  if (!value) return "Password is required";
  if (value.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  return new TextEncoder().encode(value).length > 72 ? "Password must be at most 72 bytes" : "";
}

// Descriptions are limited to this many characters by the API
export const MAX_DESCRIPTION = 5000;

export function description(value) {
  return value.length > MAX_DESCRIPTION ? `Description must be at most ${MAX_DESCRIPTION} characters` : "";
}

// Returns only the fields that have an error
export function collectErrors(checks) {
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message));
}

// Props for an input with an optional error message below it
export function fieldProps(id, error) {
  return { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
}
