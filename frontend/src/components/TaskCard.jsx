import { Link } from "react-router-dom";
import { formatDay, isOverdue } from "../utils/dates";
import can from "../utils/permissions";
import StatusSelect from "./StatusSelect";
import TrashIcon from "./TrashIcon";

export default function TaskCard({ task, assignee, onStatusChange, onEdit, onDelete }) {
  const overdue = isOverdue(task);
  const assigneeName = assignee?.name ?? (task.assignee_id ? `User #${task.assignee_id}` : "Unassigned");
  const canUpdate = can(task, "task:update");
  const canDelete = can(task, "task:delete");

  return (
    <article className="task-card">
      <div className="task-top">
        <span className={`badge badge-${task.priority.toLowerCase()}`}>{task.priority}</span>
        {task.due_date && (
          <span className={`due${overdue ? " due-overdue" : ""}`}>
            {overdue ? "Overdue: " : "Due "}{formatDay(task.due_date)}
          </span>
        )}
      </div>
      <h4 className="task-title"><Link to={`/tasks/${task.id}`}>{task.title}</Link></h4>
      {task.description && <p className="task-desc">{task.description}</p>}
      <div className={`task-assignee${task.assignee_id ? "" : " muted"}`}>{assigneeName}</div>
      {(canUpdate || canDelete) && (
        <div className="task-actions">
          {canUpdate && (
            <>
              <StatusSelect task={task} onChange={(status) => onStatusChange(task, status)} />
              <button type="button" className="btn btn-small" onClick={() => onEdit(task)}>Edit</button>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              className="btn-icon"
              aria-label={`Delete task ${task.title}`}
              title="Delete task"
              onClick={() => onDelete(task)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
