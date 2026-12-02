import can from "../utils/permissions";
import { describeMissing } from "../utils/completion";
import { STATUSES } from "../utils/statuses";

// Status dropdown. Completed is disabled until the backend says the task may be completed;
// the option and the tooltip name what is missing (from the API's missing_for_completion).
export default function StatusSelect({ task, disabled = false, onChange }) {
  const blocked = task.status !== "Completed" && !can(task, "task:complete");
  const missing = (task.missing_for_completion ?? []).join(", ");
  return (
    <select
      aria-label={`Status of ${task.title}`}
      title={blocked && missing ? `To mark it Completed, add ${describeMissing(task)}` : undefined}
      value={task.status}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {STATUSES.map((status) => {
        const off = status === "Completed" && blocked;
        return (
          <option key={status} value={status} disabled={off}>
            {off ? `Completed (needs ${missing || "more details"})` : status}
          </option>
        );
      })}
    </select>
  );
}
