import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api";
import SearchBar from "./SearchBar";
import { formatDay, isOverdue } from "../utils/dates";
import formatError from "../utils/formatError";

const PAGE_SIZE = 20;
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

// Search, filters and pages are handled by GET /api/tasks/my.
// projects is null until loaded. Changing `version` reloads everything.
export default function Overview({ user, version, projects, onOpenProject, onFocusProjects, onError }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [stats, setStats] = useState({ status: "loading", total: 0, inProgress: 0 });
  const [list, setList] = useState({ status: "loading", items: [], total: 0, page: 0, pages: 0 });
  const listHeading = useRef(null);
  const listRequest = useRef(0); // ignores responses that a newer request has replaced
  const setFilter = (key) => (value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const projectOptions = [
    { value: "", label: "All" },
    ...(projects ?? [])
      .map((p) => ({ value: String(p.id), label: p.name }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
  // Falls back to "All" if the chosen project is gone
  const projectFilter = projectOptions.some((o) => o.value === filters.project) ? filters.project : "";
  const active = { ...filters, project: projectFilter };
  const filtersActive = Boolean(filters.search.trim() || filters.priority || filters.status || projectFilter);

  // Unfiltered totals for the stat cards
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get("/tasks/my", { params: { limit: 1 } }),
      api.get("/tasks/my", { params: { limit: 1, status: "In Progress" } }),
    ])
      .then(([all, inProgress]) => {
        if (!cancelled) setStats({ status: "ready", total: all.data.total, inProgress: inProgress.data.total });
      })
      .catch((err) => {
        if (cancelled) return;
        setStats({ status: "error", total: 0, inProgress: 0 });
        onError(formatError(err, "Failed to load your tasks"));
      });
    return () => { cancelled = true; };
  }, [version, onError]);

  // Loads one page; page 1 replaces the list, later pages are appended ("Load more")
  const loadList = useCallback(async (f, page) => {
    const request = ++listRequest.current;
    const params = { limit: PAGE_SIZE, page };
    if (f.search.trim()) params.q = f.search.trim();
    if (f.priority) params.priority = f.priority;
    if (f.status) params.status = f.status;
    if (f.project) params.project_id = f.project;
    try {
      const res = await api.get("/tasks/my", { params });
      if (request !== listRequest.current) return;
      setList((prev) => ({
        status: "ready",
        items: page === 1 ? res.data.items : [...prev.items, ...res.data.items],
        total: res.data.total,
        page,
        pages: res.data.pages,
      }));
    } catch (err) {
      if (request !== listRequest.current) return;
      if (page === 1) setList({ status: "error", items: [], total: 0, page: 0, pages: 0 });
      onError(formatError(err, "Failed to load your tasks"));
    }
  }, [onError]);

  // Typing is debounced so each keystroke is not a request
  useEffect(() => {
    const timer = setTimeout(
      () => loadList({ search: filters.search, priority: filters.priority, status: filters.status, project: projectFilter }, 1),
      250
    );
    return () => clearTimeout(timer);
  }, [filters.search, filters.priority, filters.status, projectFilter, version, loadList]);

  // The other filters are cleared too, so the list always matches the number on the card
  const showTasks = (statusFilter) => {
    setFilters({ ...NO_FILTERS, status: statusFilter });
    listHeading.current.focus({ preventScroll: true });
    listHeading.current.scrollIntoView({ block: "start" });
  };

  const statsReady = stats.status === "ready";
  const listReady = list.status === "ready";

  return (
    <div className="overview">
      <h2>Welcome back, {user.name}</h2>
      <p className="muted">Here is your progress overview for today.</p>

      <div className="stats">
        <StatCard icon="tasks" label="My Tasks" value={statsReady ? stats.total : "–"} onClick={() => showTasks("")} />
        <StatCard
          icon="progress"
          label="In Progress"
          value={statsReady ? stats.inProgress : "–"}
          onClick={() => showTasks("In Progress")}
        />
        <StatCard icon="projects" label="Projects" value={projects ? projects.length : "–"} onClick={onFocusProjects} />
      </div>

      <h3 ref={listHeading} tabIndex={-1}>
        My Tasks
        {filtersActive && listReady && statsReady && <span className="count"> {list.total} of {stats.total}</span>}
      </h3>
      {statsReady && stats.total > 0 && (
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
      {list.status === "loading" && <p className="empty">Loading tasks...</p>}
      {list.status === "error" && <p className="empty">Your tasks could not be loaded.</p>}
      {listReady && list.total === 0 && (
        <p className="empty">
          {filtersActive ? "No matching tasks" : "No tasks are assigned to you or created by you yet."}
        </p>
      )}
      {list.items.length > 0 && (
        <ul className="my-task-list">
          {list.items.map((t) => (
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
      {listReady && list.page < list.pages && (
        <div className="load-more">
          <span className="muted">Showing {list.items.length} of {list.total}</span>
          <button type="button" className="btn" onClick={() => loadList(active, list.page + 1)}>Load more</button>
        </div>
      )}
    </div>
  );
}
