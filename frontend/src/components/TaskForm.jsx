import { useState } from "react";

// Creates or edits a task. onSubmit returns a promise.
export default function TaskForm({ task, members, onSubmit, onCancel }) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState(task?.priority ?? "Medium");
  const [issueType, setIssueType] = useState(task?.issue_type ?? "Task");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assignee_id ? String(task.assignee_id) : "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    onSubmit({
      title: title.trim(),
      description,
      priority,
      issue_type: issueType,
      due_date: dueDate || null,
      assignee_id: assigneeId ? Number(assigneeId) : null,
    }).finally(() => setSaving(false));
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <label>Title
        <input placeholder="Task title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
      </label>
      <label>Description
        <textarea placeholder="What needs to be done?" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="form-row">
        <label>Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        <label>Type
          <select value={issueType} onChange={(e) => setIssueType(e.target.value)}>
            <option>Task</option>
            <option>Bug</option>
            <option>Story</option>
          </select>
        </label>
        <label>Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>
      <label>Assignee
        <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">Unassigned</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.email})</option>)}
        </select>
      </label>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving..." : task ? "Save changes" : "Create task"}</button>
      </div>
    </form>
  );
}
