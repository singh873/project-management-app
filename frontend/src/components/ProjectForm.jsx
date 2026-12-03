import { useState } from "react";

// Edits a project's name and description. onSubmit returns a promise.
export default function ProjectForm({ project, onSubmit, onCancel }) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    onSubmit({ name: name.trim(), description }).finally(() => setSaving(false));
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label>Name
        <input placeholder="Project name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label>Description
        <textarea placeholder="Description" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
      </div>
    </form>
  );
}
