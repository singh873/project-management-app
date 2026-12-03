import { Link } from "react-router-dom";
import { formatDay, isOverdue } from "../utils/dates";
import StatusSelect from "./StatusSelect";
import TrashIcon from "./TrashIcon";

export default function TaskCard({ task, assignee, onStatusChange, onEdit, onDelete }) {
  const overdue = isOverdue(task);
  const canUpdate = task.allowed_actions?.includes("task:update");
  const canDelete = task.allowed_actions?.includes("task:delete");
  const assigneeName = assignee?.name ?? (task.assignee_id ? `User #${task.assignee_id}` : "Unassigned");

  return (
    <article className="task-card">
      <div className="task-top">
        <span className={`badge badge-${task.priority.toLowerCase()}`}>{task.priority}</span>
        {task.due_date && <span className={overdue ? "due due-overdue" : "due"}>{overdue ? "Overdue: " : "Due "}{formatDay(task.due_date)}</span>}
      </div>
      <h4 className="task-title"><Link to={`/tasks/${task.id}`}>{task.title}</Link></h4>
      {task.description && <p className="task-desc">{task.description}</p>}
      <p className={task.assignee_id ? "task-assignee" : "task-assignee muted"}>{assigneeName}</p>
      {(canUpdate || canDelete) && (
        <div className="task-actions">
          {canUpdate && <StatusSelect task={task} onChange={(status) => onStatusChange(task, status)} />}
          {canUpdate && <button type="button" className="btn btn-small" onClick={() => onEdit(task)}>Edit</button>}
          {canDelete && <button type="button" className="btn-icon" title="Delete task" onClick={() => onDelete(task)}><TrashIcon /></button>}
        </div>
      )}
    </article>
  );
}
