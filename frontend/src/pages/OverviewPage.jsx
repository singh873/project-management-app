import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import api from "../api";
import { formatDay, isOverdue } from "../utils/dates";

const PAGE_SIZE = 20;

// Query params for GET /tasks/my; empty filters are left out
const toParams = (search, priority, status, projectId) => ({
  q: search.trim() || undefined,
  priority: priority || undefined,
  status: status || undefined,
  project_id: projectId || undefined,
  limit: PAGE_SIZE,
});

// "/": stats from GET /dashboard/stats and the user's own tasks from GET /tasks/my
export default function OverviewPage() {
  const { user, projects } = useOutletContext();
  const [stats, setStats] = useState(null);
  const [tasks, setTasks] = useState(null); // null while loading
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [projectId, setProjectId] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const filtering = Boolean(search.trim() || priority || status || projectId);

  useEffect(() => {
    api.get("/dashboard/stats")
      .then((res) => setStats(res.data))
      .catch((err) => setError(err.response?.data?.detail || "Failed to load the stats"));
  }, []);

  // Reload the list when a filter changes; typing is debounced
  useEffect(() => {
    let ignore = false;
    const timer = setTimeout(() => {
      api.get("/tasks/my", { params: toParams(search, priority, status, projectId) })
        .then((res) => {
          if (ignore) return;
          setTasks(res.data.items);
          setTotal(res.data.total);
          setPage(1);
          setPages(res.data.pages);
        })
        .catch((err) => setError(err.response?.data?.detail || "Failed to load your tasks"));
    }, 250);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [search, priority, status, projectId]);

  const loadMore = () => {
    api.get("/tasks/my", { params: { ...toParams(search, priority, status, projectId), page: page + 1 } })
      .then((res) => {
        setTasks((prev) => [...prev, ...res.data.items]);
        setPage(page + 1);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to load more tasks"));
  };

  // A stat card; it is a link when `to` is given
  const stat = (label, value, to) => {
    const body = <><span className="stat-value">{stats ? value : "–"}</span><span className="muted">{label}</span></>;
    return to ? <Link to={to} className="stat-card stat-link">{body}</Link> : <div className="stat-card">{body}</div>;
  };

  const emptyText = filtering ? "No matching tasks" : <>No tasks are assigned to you or created by you yet. <Link to="/projects">Open a project</Link> to add one.</>;

  return (
    <div className="overview">
      <h2>Welcome back, {user.name}</h2>
      <p className="muted">Here is your progress overview for today.</p>
      {error && <p className="banner banner-error">{error}</p>}

      <div className="stats">
        {stat("Total Projects", stats?.total_projects, "/projects")}
        {stat("Active Projects", stats?.active_projects, "/projects")}
        {stat("Total Tasks", stats?.total_tasks)}
        {stat("Completed Tasks", stats?.completed_tasks)}
        {stat("Pending Tasks", stats?.pending_tasks)}
      </div>

      <h3>My Tasks {filtering && tasks && <span className="count">{total} matching</span>}</h3>
      <div className="search-bar">
        <input type="search" placeholder="Search task or project" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          <option>High</option>
          <option>Medium</option>
          <option>Low</option>
        </select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option>Todo</option>
          <option>In Progress</option>
          <option>Completed</option>
        </select>
        <select aria-label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All projects</option>
          {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {tasks === null && <p className="page-loading">Loading tasks...</p>}
      {tasks?.length === 0 && <p className="empty">{emptyText}</p>}
      <ul className="my-task-list">
        {tasks?.map((t) => (
          <li key={t.id} className="my-task-row">
            <button type="button" className="my-task-title" onClick={() => navigate(`/tasks/${t.id}`)}>{t.title}</button>
            <div className="my-task-meta">
              {t.assigned_to_me && <span className="relation-tag">Assigned to me</span>}
              {t.created_by_me && <span className="relation-tag">Created by me</span>}
              <button type="button" className="project-badge" onClick={() => navigate(`/projects/${t.project_id}`)}>{t.project_name}</button>
              <span className={`badge badge-${t.priority.toLowerCase()}`}>{t.priority}</span>
              <span className={`status-pill status-${t.status.toLowerCase().replace(" ", "-")}`}>{t.status}</span>
              {t.due_date ? <span className={isOverdue(t) ? "due due-overdue" : "due"}>{isOverdue(t) ? "Overdue: " : "Due "}{formatDay(t.due_date)}</span> : <span className="due">No due date</span>}
            </div>
          </li>
        ))}
      </ul>
      {page < pages && (
        <div className="load-more">
          <span className="muted">Showing {tasks.length} of {total}</span>
          <button type="button" className="btn" onClick={loadMore}>Load more</button>
        </div>
      )}
    </div>
  );
}
