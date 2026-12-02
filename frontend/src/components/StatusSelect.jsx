import can from "../utils/permissions";
import { STATUSES } from "../utils/statuses";

// Status dropdown. Completed is disabled until the backend says the task may be completed
// (it needs an assignee, a description and a due date).
export default function StatusSelect({ task, disabled = false, onChange }) {
  const canComplete = can(task, "task:complete");
  return (
    <select
      aria-label={`Status of ${task.title}`}
      value={task.status}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {STATUSES.map((status) => {
        const blocked = status === "Completed" && task.status !== "Completed" && !canComplete;
        return (
          <option key={status} value={status} disabled={blocked}>
            {blocked ? "Completed (needs assignee, description, due date)" : status}
          </option>
        );
      })}
    </select>
  );
}
