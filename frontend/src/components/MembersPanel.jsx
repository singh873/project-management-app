import { useState } from "react";
import FieldError from "./FieldError";
import { Button } from "./Spinner";
import { email as checkEmail, fieldProps } from "../utils/validation";

// Turns the input into the request body: digits are a user id, anything else must be an email.
// Returns { body } or { error }.
function parseMember(value) {
  const text = value.trim();
  if (!text) return { error: "Enter an email address or a user ID" };
  if (/^\d+$/.test(text)) {
    // Longer ids cannot be sent exactly as a JavaScript number
    if (text.length > 15 || Number(text) < 1) return { error: "Enter a valid user ID" };
    return { body: { user_id: Number(text) } };
  }
  if (checkEmail(text)) return { error: "Enter a valid email address or a numeric user ID" };
  return { body: { email: text } };
}

// onAdd(body) gets { email } or { user_id } and returns a promise of true on success
export default function MembersPanel({ members, ownerId, canAdd, canRemove, onAdd, onRemove }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (adding) return;
    const { body, error: problem } = parseMember(value);
    if (problem) {
      setError(problem);
      return;
    }
    setAdding(true);
    if (await onAdd(body)) setValue("");
    setAdding(false);
  };

  return (
    <section className="members" aria-label="Project members">
      <ul className="member-list">
        {members.map((m) => (
          <li key={m.id} className="member" title={m.email}>
            <span className="avatar" aria-hidden="true">{m.name.charAt(0).toUpperCase()}</span>
            {m.name}
            {m.id === ownerId && <span className="muted">Owner</span>}
            {canRemove && m.id !== ownerId && (
              <button type="button" className="btn-icon" aria-label={`Remove ${m.name}`} onClick={() => onRemove(m)}>×</button>
            )}
          </li>
        ))}
      </ul>
      {canAdd && (
        <form className="inline-form member-form" onSubmit={handleAdd} noValidate>
          <span className="field-stack">
            <input
              {...fieldProps("member-id", error)}
              type="text"
              placeholder="Email or User ID"
              aria-label="Email or user ID to add"
              autoComplete="off"
              value={value}
              onChange={(e) => { setValue(e.target.value); setError(""); }}
            />
            <FieldError id="member-id" message={error} />
          </span>
          <Button type="submit" className="btn btn-primary" loading={adding} aria-label="Add member">Add</Button>
        </form>
      )}
    </section>
  );
}
