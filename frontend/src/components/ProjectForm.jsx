import { useState } from "react";

// Creates or edits a project. onSubmit returns a promise.
export default function ProjectForm({ project, onSubmit, onCancel }) {
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [priority, setPriority] = useState(project?.priority ?? "Medium");
  const [dueDate, setDueDate] = useState(project?.due_date ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    onSubmit({
      name: name.trim(),
      description,
      priority,
      due_date: dueDate || null,
    }).finally(() => setSaving(false));
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label>Name
        <input placeholder="Project name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label>Description
        <textarea placeholder="What is this project about?" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="form-row">
        <label>Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        <label>Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving..." : project ? "Save changes" : "Create project"}</button>
      </div>
    </form>
  );
}
