// due_date is a plain "YYYY-MM-DD" day, so build it in local time to avoid shifting a day.
export const formatDay = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

// created_at / updated_at are UTC timestamps from the API, shown in the viewer's local time
export const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

const todayString = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export const isOverdue = (task) =>
  Boolean(task.due_date) && task.status !== "Completed" && task.due_date < todayString();
