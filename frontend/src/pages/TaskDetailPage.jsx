import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import Modal from "../components/Modal";
import StatusSelect from "../components/StatusSelect";
import TaskForm from "../components/TaskForm";
import { useToast } from "../components/toast-context";
import { formatDateTime, formatDay, isOverdue } from "../utils/dates";
import "../style/TaskDetail.css";

// /tasks/:id: every field of one task and the actions the user may take
export default function TaskDetailPage({ id }) {
  const [task, setTask] = useState(null);
  const [members, setMembers] = useState([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    api.get(`/tasks/${id}`)
      .then((res) => {
        setTask(res.data);
        return api.get(`/projects/${res.data.project_id}/members`);
      })
      .then((res) => setMembers(res.data))
      .catch((err) => setLoadError(err.response.status === 422 ? "Task not found" : err.response.data?.detail || "Failed to load the task"));
  }, [id]);

  if (loadError) {
    return (
      <div className="not-found">
        <p className="banner banner-error">{loadError}</p>
        <Link to="/">Back to overview</Link>
      </div>
    );
  }
  if (!task) return <p className="page-loading">Loading task...</p>;

  const url = `/projects/${task.project_id}/tasks/${task.id}`;
  const nameOf = (userId) => (userId ? members.find((m) => m.id === userId)?.name ?? `User #${userId}` : "Unassigned");
  const canUpdate = task.allowed_actions?.includes("task:update");
  const canDelete = task.allowed_actions?.includes("task:delete");
  const blocked = task.status !== "Completed" && !task.allowed_actions?.includes("task:complete") && task.missing_for_completion?.length > 0;
  const overdue = isOverdue(task);
  const dueText = task.due_date ? `${formatDay(task.due_date)}${overdue ? " (overdue)" : ""}` : "No due date";

  const changeStatus = (status) => {
    setSaving(true);
    api.put(url, { status })
      .then((res) => {
        setTask(res.data);
        setError("");
        toast(`Moved to ${status}`);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to update the status"))
      .finally(() => setSaving(false));
  };

  const save = (data) =>
    api.put(url, data)
      .then((res) => {
        setTask(res.data);
        setEditing(false);
        toast("Task updated");
      })
      .catch((err) => setEditError(err.response?.data?.detail || "Failed to update the task"));

  const remove = () => {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    api.delete(url)
      .then(() => {
        toast("Task deleted");
        navigate(`/projects/${task.project_id}`);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete the task"));
  };

  const openEdit = () => {
    setEditError("");
    setEditing(true);
  };

  return (
    <div className="task-detail">
      <nav className="breadcrumb">
        <Link to="/projects">Projects</Link> / <Link to={`/projects/${task.project_id}`}>{task.project_name}</Link> / <span>{task.title}</span>
      </nav>
      {error && <p className="banner banner-error">{error}</p>}

      <div className="task-detail-header">
        <h2>{task.title}</h2>
        <div className="task-detail-tags">
          <span className={`status-pill status-${task.status.toLowerCase().replace(" ", "-")}`}>{task.status}</span>
          <span className={`badge badge-${task.priority.toLowerCase()}`}>{task.priority} priority</span>
        </div>
      </div>

      <div className="task-detail-actions">
        {canUpdate && <label className="status-control">Status <StatusSelect task={task} disabled={saving} onChange={changeStatus} /></label>}
        {canUpdate && <button type="button" className="btn" onClick={openEdit}>Edit task</button>}
        {canDelete && <button type="button" className="btn btn-danger-text" onClick={remove}>Delete task</button>}
        {canUpdate && blocked && <p className="completion-hint">To mark this task Completed, add: {task.missing_for_completion.join(", ")}.</p>}
        {!canUpdate && !canDelete && <p className="muted">Only the task's creator or assignee can change it, and only the project owner can delete it while it is in Todo.</p>}
      </div>

      <section className="task-detail-body">
        <h3>Description</h3>
        <p className={task.description ? "task-description" : "muted"}>{task.description || "No description"}</p>
      </section>

      <dl className="task-facts">
        <div><dt>Project</dt><dd><Link to={`/projects/${task.project_id}`}>{task.project_name}</Link></dd></div>
        <div><dt>Assignee</dt><dd>{nameOf(task.assignee_id)}</dd></div>
        <div><dt>Created by</dt><dd>{nameOf(task.created_by)}</dd></div>
        <div><dt>Due date</dt><dd className={overdue ? "due-overdue" : undefined}>{dueText}</dd></div>
        <div><dt>Type</dt><dd>{task.issue_type}</dd></div>
        <div><dt>Created</dt><dd>{formatDateTime(task.created_at)}</dd></div>
        <div><dt>Last updated</dt><dd>{formatDateTime(task.updated_at)}</dd></div>
      </dl>

      {editing && (
        <Modal title="Edit task" error={editError} onClose={() => setEditing(false)}>
          <TaskForm task={task} members={members} onSubmit={save} onCancel={() => setEditing(false)} />
        </Modal>
      )}
    </div>
  );
}
