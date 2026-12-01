import { useState } from "react";

export default function ProjectForm({ project, onSubmit, onCancel }) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    await onSubmit({ name: name.trim(), description });
    setSaving(false);
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label>
        Name
        <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label>
        Description
        <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>Save changes</button>
      </div>
    </form>
  );
}
