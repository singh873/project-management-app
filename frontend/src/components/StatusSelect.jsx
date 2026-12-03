// "Completed" stays disabled until the backend allows it (allowed_actions / missing_for_completion)
export default function StatusSelect({ task, disabled, onChange }) {
  const blocked = task.status !== "Completed" && !task.allowed_actions?.includes("task:complete");
  const missing = task.missing_for_completion?.join(", ") || "more details";
  const hint = blocked ? `To complete it, add: ${missing}` : undefined;

  return (
    <select aria-label="Status" title={hint} value={task.status} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option>Todo</option>
      <option>In Progress</option>
      <option value="Completed" disabled={blocked}>{blocked ? `Completed (needs ${missing})` : "Completed"}</option>
    </select>
  );
}
