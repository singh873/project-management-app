// What the task still needs, as text: "a description and a due date"
// The list comes from the API (missing_for_completion), so it always matches the backend policy.
export function describeMissing(task) {
  const items = (task.missing_for_completion ?? []).map((m) => (m === "assignee" ? "an assignee" : `a ${m}`));
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "";
}
