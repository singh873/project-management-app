import { formatDay, isOverdue } from "../utils/dates";
import TrashIcon from "./TrashIcon";

export default function TaskCard({ task, columns, assignee, canUpdate, canDelete, canComplete, onStatusChange, onEdit, onDelete }) {
  const overdue = isOverdue(task);
  const assigneeName = assignee?.name ?? (task.assignee_id ? `User #${task.assignee_id}` : "Unassigned");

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
      <h4 className="task-title">{task.title}</h4>
      {task.description && <p className="task-desc">{task.description}</p>}
      <div className={`task-assignee${task.assignee_id ? "" : " muted"}`}>{assigneeName}</div>
      {(canUpdate || canDelete) && (
        <div className="task-actions">
          {canUpdate && (
            <>
              <select
                aria-label={`Status of ${task.title}`}
                value={task.status}
                onChange={(e) => onStatusChange(task.id, e.target.value)}
              >
                {columns.map((c) => {
                  // The backend only allows Completed once the task has an assignee and all details
                  const blocked = c === "Completed" && task.status !== "Completed" && !canComplete;
                  return (
                    <option key={c} value={c} disabled={blocked}>
                      {blocked ? "Completed (needs assignee, description, due date)" : c}
                    </option>
                  );
                })}
              </select>
              <button type="button" className="btn btn-small" onClick={() => onEdit(task)}>Edit</button>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              className="btn-icon"
              aria-label={`Delete task ${task.title}`}
              title="Delete task"
              onClick={() => onDelete(task.id)}
            >
              <TrashIcon />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
