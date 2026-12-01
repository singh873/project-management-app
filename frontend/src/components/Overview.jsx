import { useRef, useState } from "react";
import SearchBar from "./SearchBar";
import { formatDay, isOverdue } from "../utils/dates";
import matches from "../utils/matches";

const NO_FILTERS = { search: "", priority: "", status: "", project: "" };
const toOptions = (values) => [{ value: "", label: "All" }, ...values.map((v) => ({ value: v, label: v }))];
const PRIORITY_OPTIONS = toOptions(["High", "Medium", "Low"]);
const STATUS_OPTIONS = toOptions(["Todo", "In Progress", "Completed"]);

const ICONS = {
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  progress: "M12 3a9 9 0 1 0 9 9M12 7v5l3 2",
  projects: "M3 6h6l2 2h10v11H3z",
};

function StatCard({ icon, label, value, onClick }) {
  return (
    <button type="button" className="stat-card" onClick={onClick}>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
      <span>
        <span className="stat-value">{value}</span>
        <span className="muted">{label}</span>
      </span>
    </button>
  );
}

// myTasks: { status: "loading" | "ready" | "error", tasks: [] }. projectCount is null until loaded.
export default function Overview({ user, myTasks, projectCount, onOpenProject, onFocusProjects }) {
  const { status, tasks } = myTasks;
  const ready = status === "ready";
  const [filters, setFilters] = useState(NO_FILTERS);
  const listHeading = useRef(null);
  const setFilter = (key) => (value) => setFilters((prev) => ({ ...prev, [key]: value }));

  // Only projects that have tasks in this list, keyed by id because names can repeat
  const projectOptions = [
    { value: "", label: "All" },
    ...[...new Map(tasks.map((t) => [String(t.project_id), t.project_name]))]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
  // Falls back to "All" if the chosen project is gone
  const projectFilter = projectOptions.some((o) => o.value === filters.project) ? filters.project : "";

  const visible = tasks.filter((t) =>
    (matches(t.title, filters.search) || matches(t.project_name, filters.search)) &&
    (!filters.priority || t.priority === filters.priority) &&
    (!filters.status || t.status === filters.status) &&
    (!projectFilter || String(t.project_id) === projectFilter)
  );

  // The other filters are cleared too, so the list always matches the number on the card
  const showTasks = (statusFilter) => {
    setFilters({ ...NO_FILTERS, status: statusFilter });
    listHeading.current.focus({ preventScroll: true });
    listHeading.current.scrollIntoView({ block: "start" });
  };

  return (
    <div className="overview">
      <h2>Welcome back, {user.name}</h2>
      <p className="muted">Here is your progress overview for today.</p>

      <div className="stats">
        <StatCard icon="tasks" label="My Tasks" value={ready ? tasks.length : "–"} onClick={() => showTasks("")} />
        <StatCard
          icon="progress"
          label="In Progress"
          value={ready ? tasks.filter((t) => t.status === "In Progress").length : "–"}
          onClick={() => showTasks("In Progress")}
        />
        <StatCard icon="projects" label="Projects" value={projectCount ?? "–"} onClick={onFocusProjects} />
      </div>

      <h3 ref={listHeading} tabIndex={-1}>
        My Tasks
        {visible.length !== tasks.length && <span className="count"> {visible.length} of {tasks.length}</span>}
      </h3>
      {tasks.length > 0 && (
        <SearchBar
          value={filters.search}
          onChange={setFilter("search")}
          placeholder="Search task or project"
          label="Search my tasks"
          filters={[
            { label: "Priority", value: filters.priority, onChange: setFilter("priority"), options: PRIORITY_OPTIONS },
            { label: "Status", value: filters.status, onChange: setFilter("status"), options: STATUS_OPTIONS },
            { label: "Project", value: projectFilter, onChange: setFilter("project"), options: projectOptions },
          ]}
        />
      )}
      {tasks.length > 0 && visible.length === 0 && <p className="empty">No matching tasks</p>}
      {status === "loading" && <p className="empty">Loading tasks...</p>}
      {status === "error" && <p className="empty">Your tasks could not be loaded.</p>}
      {ready && tasks.length === 0 && <p className="empty">No tasks are assigned to you or created by you yet.</p>}
      {visible.length > 0 && (
        <ul className="my-task-list">
          {visible.map((t) => (
            <li key={t.id} className="my-task-row">
              {/* This button covers the whole row (see Dashboard.css) */}
              <button type="button" className="my-task-title" onClick={() => onOpenProject(t.project_id)}>{t.title}</button>
              <div className="my-task-meta">
                {t.assigned_to_me && <span className="relation-tag">Assigned to me</span>}
                {t.created_by_me && <span className="relation-tag">Created by me</span>}
                <button
                  type="button"
                  className="project-badge"
                  aria-label={`Open project ${t.project_name}`}
                  onClick={() => onOpenProject(t.project_id)}
                >
                  {t.project_name}
                </button>
                <span className={`badge badge-${t.priority.toLowerCase()}`}>{t.priority}</span>
                <span className={`status-pill status-${t.status.toLowerCase().replace(" ", "-")}`}>{t.status}</span>
                <span className={`due${isOverdue(t) ? " due-overdue" : ""}`}>
                  {t.due_date ? `${isOverdue(t) ? "Overdue: " : "Due "}${formatDay(t.due_date)}` : "No due date"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
