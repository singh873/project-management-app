export default function FieldError({ id, message }) {
  if (!message) return null;
  return <span id={`${id}-error`} className="field-error">{message}</span>;
}
