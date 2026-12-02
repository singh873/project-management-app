import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import Modal from "../components/Modal";
import { PageLoading, Spinner } from "../components/Spinner";
import StatusSelect from "../components/StatusSelect";
import TaskForm from "../components/TaskForm";
import { useToast } from "../components/toast-context";
import useConfirm from "../hooks/useConfirm";
import { formatDateTime, formatDay, isOverdue } from "../utils/dates";
import formatError from "../utils/formatError";
import can from "../utils/permissions";
import { describeMissing } from "../utils/completion";
import "../style/TaskDetail.css";

// /tasks/:id — every field of one task, its timestamps, and the actions the user is allowed to take
export default function TaskDetailPage({ id }) {
  const taskId = Number(id);
  const validId = Number.isInteger(taskId) && taskId > 0;
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [task, setTask] = useState(null);
  const [members, setMembers] = useState([]);
  const [loadError, setLoadError] = useState(validId ? "" : "Task not found");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    (async () => {
      try {
        const t = (await api.get(`/tasks/${taskId}`)).data;
        const m = (await api.get(`/projects/${t.project_id}/members`)).data;
        if (cancelled) return;
        setTask(t);
        setMembers(m);
      } catch (err) {
        if (!cancelled) setLoadError(formatError(err, "Failed to load the task"));
      }
    })();
    return () => { cancelled = true; };
  }, [taskId, validId]);

  const url = task && `/projects/${task.project_id}/tasks/${task.id}`;
  const nameOf = (userId) => (userId ? members.find((m) => m.id === userId)?.name ?? `User #${userId}` : "Unassigned");

  const changeStatus = async (status) => {
    setSavingStatus(true);
    setError("");
    try {
      setTask((await api.put(url, { status })).data);
      toast(`Moved to ${status}`);
    } catch (err) {
      setError(formatError(err, "Failed to update the status"));
    }
    setSavingStatus(false);
  };

  const save = async (data) => {
    setEditError("");
    try {
      setTask((await api.put(url, data)).data);
      setEditing(false);
      toast("Task updated");
    } catch (err) {
      setEditError(formatError(err, "Failed to update the task"));
    }
  };

  const remove = () =>
    confirm({
      title: "Delete task?",
      message: `"${task.title}" will be deleted. This cannot be undone.`,
      confirmLabel: "Delete task",
      action: async () => {
        await api.delete(url);
        toast("Task deleted");
        navigate(`/projects/${task.project_id}`);
      },
    });

  if (loadError) {
    return (
      <div className="not-found">
        <div className="banner banner-error" role="alert">{loadError}</div>
        <Link to="/">Back to overview</Link>
      </div>
    );
  }
  if (!task) return <PageLoading text="Loading task..." />;

  const canUpdate = can(task, "task:update");
  const canDelete = can(task, "task:delete");
  const overdue = isOverdue(task);

  return (
    <div className="task-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/projects">Projects</Link> <span aria-hidden="true">/</span>{" "}
        <Link to={`/projects/${task.project_id}`}>{task.project_name}</Link> <span aria-hidden="true">/</span> <span>{task.title}</span>
      </nav>
      {error && <div className="banner banner-error" role="alert">{error}</div>}

      <div className="task-detail-header">
        <h2>{task.title}</h2>
        <div className="task-detail-tags">
          <span className={`status-pill status-${task.status.toLowerCase().replace(" ", "-")}`}>{task.status}</span>
          <span className={`badge badge-${task.priority.toLowerCase()}`}>{task.priority} priority</span>
        </div>
      </div>

      <div className="task-detail-actions" aria-label="Task actions">
        {canUpdate && (
          <label className="status-control">
            Status
            <StatusSelect task={task} disabled={savingStatus} onChange={changeStatus} />
            {savingStatus && <Spinner small />}
          </label>
        )}
        {canUpdate && <button type="button" className="btn" onClick={() => { setEditError(""); setEditing(true); }}>Edit task</button>}
        {canDelete && <button type="button" className="btn btn-danger-text" onClick={remove}>Delete task</button>}
        {canUpdate && task.status !== "Completed" && !can(task, "task:complete") && task.missing_for_completion?.length > 0 && (
          <p className="completion-hint" role="note">To mark this task Completed, add {describeMissing(task)}.</p>
        )}
        {!canUpdate && !canDelete && (
          <p className="muted">Only the task&apos;s creator or assignee can change it, and only the project owner can delete it while it is in Todo.</p>
        )}
      </div>

      <section className="task-detail-body">
        <h3>Description</h3>
        <p className={task.description ? "task-description" : "muted"}>{task.description || "No description"}</p>
      </section>

      <dl className="task-facts">
        <div><dt>Project</dt><dd><Link to={`/projects/${task.project_id}`}>{task.project_name}</Link></dd></div>
        <div><dt>Assignee</dt><dd>{nameOf(task.assignee_id)}</dd></div>
        <div><dt>Created by</dt><dd>{nameOf(task.created_by)}</dd></div>
        <div>
          <dt>Due date</dt>
          <dd className={overdue ? "due-overdue" : undefined}>
            {task.due_date ? `${formatDay(task.due_date)}${overdue ? " (overdue)" : ""}` : "No due date"}
          </dd>
        </div>
        <div><dt>Type</dt><dd>{task.issue_type}</dd></div>
        <div><dt>Created</dt><dd>{formatDateTime(task.created_at)}</dd></div>
        <div><dt>Last updated</dt><dd>{formatDateTime(task.updated_at)}</dd></div>
      </dl>

      {editing && (
        <Modal title="Edit task" error={editError} onClose={() => setEditing(false)}>
          <TaskForm task={task} members={members} onSubmit={save} onCancel={() => setEditing(false)} />
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}
