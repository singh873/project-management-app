import { useState } from "react";
import FieldError from "./FieldError";
import { Button } from "./Spinner";
import { collectErrors, description as checkDescription, fieldProps, maxLength, required } from "../utils/validation";

// Creates or edits a task. onSubmit returns a promise; the button shows a spinner meanwhile.
export default function TaskForm({ task, initialTitle = "", members, onSubmit, onCancel }) {
  const [title, setTitle] = useState(task?.title ?? initialTitle);
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState(task?.priority ?? "Medium");
  const [issueType, setIssueType] = useState(task?.issue_type ?? "Task");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [assigneeId, setAssigneeId] = useState(task?.assignee_id ? String(task.assignee_id) : "");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const found = collectErrors({ title: required(title, "Title") || maxLength(title, 200, "Title"), description: checkDescription(description) });
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    await onSubmit({
      title: title.trim(),
      description,
      priority,
      issue_type: issueType,
      due_date: dueDate || null,
      assignee_id: assigneeId ? Number(assigneeId) : null,
    });
    setSaving(false);
  };

  const assigneeListed = !assigneeId || members.some((m) => String(m.id) === assigneeId);

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <label>
        Title
        <input
          {...fieldProps("task-title", errors.title)}
          value={title}
          onChange={(e) => { setTitle(e.target.value); setErrors({}); }}
          autoFocus
        />
        <FieldError id="task-title" message={errors.title} />
      </label>
      <label>
        Description
        <textarea
          {...fieldProps("task-description", errors.description)}
          rows={4}
          value={description}
          onChange={(e) => { setDescription(e.target.value); setErrors({}); }}
        />
        <FieldError id="task-description" message={errors.description} />
      </label>
      <div className="form-row">
        <label>
          Priority
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        <label>
          Type
          <select value={issueType} onChange={(e) => setIssueType(e.target.value)}>
            <option>Task</option>
            <option>Bug</option>
            <option>Story</option>
          </select>
        </label>
        <label>
          Due date
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>
      <label>
        Assignee
        <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
          <option value="">Unassigned</option>
          {!assigneeListed && <option value={assigneeId}>User #{assigneeId}</option>}
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.name} ({m.email})</option>
          ))}
        </select>
      </label>
      <div className="form-actions">
        <button type="button" className="btn" disabled={saving} onClick={onCancel}>Cancel</button>
        <Button type="submit" className="btn btn-primary" loading={saving}>
          {task ? "Save changes" : "Create task"}
        </Button>
      </div>
    </form>
  );
}
