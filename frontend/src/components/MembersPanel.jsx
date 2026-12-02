import { useState } from "react";

export default function MembersPanel({ members, ownerId, canAdd, canRemove, onAdd, onRemove }) {
  const [memberId, setMemberId] = useState("");

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!memberId.trim()) return;
    if (await onAdd(Number(memberId))) setMemberId("");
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
        <form className="inline-form" onSubmit={handleAdd}>
          <input
            type="number"
            min="1"
            placeholder="User ID"
            aria-label="User ID to add"
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" aria-label="Add member">Add</button>
        </form>
      )}
    </section>
  );
}
