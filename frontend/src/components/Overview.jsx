import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import SearchBar from "./SearchBar";
import { PageLoading, Button } from "./Spinner";
import { formatDay, isOverdue } from "../utils/dates";
import formatError from "../utils/formatError";

const PAGE_SIZE = 20;
const NO_FILTERS = { search: "", priority: "", status: "", project: "" };
const toOptions = (values) => [{ value: "", label: "All" }, ...values.map((v) => ({ value: v, label: v }))];
const PRIORITY_OPTIONS = toOptions(["High", "Medium", "Low"]);
const STATUS_OPTIONS = toOptions(["Todo", "In Progress", "Completed"]);

const ICONS = {
  projects: "M3 6h6l2 2h10v11H3z",
  active: "M13 2 3 14h9l-1 8 10-12h-9l1-8z",
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  completed: "M20 6 9 17l-5-5",
  pending: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
};

// A stat card is a link when `to` is given
function StatCard({ icon, label, value, to }) {
  const body = (
    <>
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
      <span>
        <span className="stat-value">{value}</span>
        <span className="muted">{label}</span>
      </span>
    </>
  );
  return to ? <Link to={to} className="stat-card stat-link">{body}</Link> : <div className="stat-card">{body}</div>;
}

// Dashboard stats come from GET /api/dashboard/stats (all of the user's projects).
// The list below is the user's own tasks (assigned or created), from GET /api/tasks/my.
export default function Overview({ user, onError }) {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [projects, setProjects] = useState(null);
  const [myTotal, setMyTotal] = useState(null); // the user's task count without filters
  const [filters, setFilters] = useState(NO_FILTERS);
  const [list, setList] = useState({ status: "loading", items: [], total: 0, page: 0, pages: 0 });
  const [loadingMore, setLoadingMore] = useState(false);
  const listRequest = useRef(0); // ignores responses that a newer request has replaced
  const setFilter = (key) => (value) => setFilters((prev) => ({ ...prev, [key]: value }));

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.get("/dashboard/stats"), api.get("/projects", { params: { limit: 100 } }), api.get("/tasks/my", { params: { limit: 1 } })])
      .then(([s, p, mine]) => {
        if (cancelled) return;
        setStats(s.data);
        setProjects(p.data.items);
        setMyTotal(mine.data.total);
      })
      .catch((err) => {
        if (!cancelled) onError(formatError(err, "Failed to load the dashboard"));
      });
    return () => { cancelled = true; };
  }, [onError]);

  const projectOptions = [
    { value: "", label: "All" },
    ...(projects ?? []).map((p) => ({ value: String(p.id), label: p.name })).sort((a, b) => a.label.localeCompare(b.label)),
  ];
  const projectFilter = projectOptions.some((o) => o.value === filters.project) ? filters.project : "";
  const active = { ...filters, project: projectFilter };
  const filtersActive = Boolean(filters.search.trim() || filters.priority || filters.status || projectFilter);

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
  }, [filters.search, filters.priority, filters.status, projectFilter, loadList]);

  const loadMore = async () => {
    setLoadingMore(true);
    await loadList(active, list.page + 1);
    setLoadingMore(false);
  };

  const value = (n) => (stats ? n : "–");

  return (
    <div className="overview">
      <h2>Welcome back, {user.name}</h2>
      <p className="muted">Here is your progress overview for today.</p>

      <div className="stats" aria-label="Project statistics">
        <StatCard icon="projects" label="Total Projects" value={value(stats?.total_projects)} to="/projects" />
        <StatCard icon="active" label="Active Projects" value={value(stats?.active_projects)} to="/projects" />
        <StatCard icon="tasks" label="Total Tasks" value={value(stats?.total_tasks)} />
        <StatCard icon="completed" label="Completed Tasks" value={value(stats?.completed_tasks)} />
        <StatCard icon="pending" label="Pending Tasks" value={value(stats?.pending_tasks)} />
      </div>

      <h3>
        My Tasks
        {filtersActive && list.status === "ready" && myTotal !== null && <span className="count"> {list.total} of {myTotal}</span>}
      </h3>
      {myTotal > 0 && (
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
      {list.status === "loading" && <PageLoading text="Loading tasks..." />}
      {list.status === "error" && <p className="empty">Your tasks could not be loaded.</p>}
      {list.status === "ready" && list.total === 0 && (
        <p className="empty">
          {filtersActive ? "No matching tasks" : <>No tasks are assigned to you or created by you yet. <Link to="/projects">Open a project</Link> to add one.</>}
        </p>
      )}
      {list.items.length > 0 && (
        <ul className="my-task-list">
          {list.items.map((t) => (
            <li key={t.id} className="my-task-row">
              {/* This button covers the whole row (see Dashboard.css) */}
              <button type="button" className="my-task-title" onClick={() => navigate(`/tasks/${t.id}`)}>{t.title}</button>
              <div className="my-task-meta">
                {t.assigned_to_me && <span className="relation-tag">Assigned to me</span>}
                {t.created_by_me && <span className="relation-tag">Created by me</span>}
                <button
                  type="button"
                  className="project-badge"
                  aria-label={`Open project ${t.project_name}`}
                  onClick={() => navigate(`/projects/${t.project_id}`)}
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
      {list.status === "ready" && list.page < list.pages && (
        <div className="load-more">
          <span className="muted">Showing {list.items.length} of {list.total}</span>
          <Button loading={loadingMore} onClick={loadMore}>Load more</Button>
        </div>
      )}
    </div>
  );
}
