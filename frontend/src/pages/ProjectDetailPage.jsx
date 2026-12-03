import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import api from "../api";
import Modal from "../components/Modal";
import ProjectForm from "../components/ProjectForm";
import TaskCard from "../components/TaskCard";
import TaskForm from "../components/TaskForm";
import { useToast } from "../components/toast-context";
import { formatDay } from "../utils/dates";

const STATUSES = ["Todo", "In Progress", "Completed"];
const PAGE_SIZE = 50;

// Query params for GET /projects/:id/tasks; empty filters are left out
const toParams = (search, priority, assignee) => ({
  q: search.trim() || undefined,
  priority: priority || undefined,
  assignee_id: assignee || undefined,
  limit: PAGE_SIZE,
});

// /projects/:id: project header, members and the Kanban board. Search, filters and pages run on the server.
export default function ProjectDetailPage({ id }) {
  const { projects, reloadProjects } = useOutletContext();
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState(null); // null while loading
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [assignee, setAssignee] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [newMember, setNewMember] = useState("");
  const [adding, setAdding] = useState(false);
  const [modal, setModal] = useState(null); // "project", "new-task" or the task being edited
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [modalError, setModalError] = useState("");
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    api.get(`/projects/${id}`)
      .then((res) => setProject(res.data))
      .catch((err) => setLoadError(err.response.status === 422 ? "Project not found" : err.response.data?.detail || "Failed to load the project"));
    api.get(`/projects/${id}/members`)
      .then((res) => setMembers(res.data))
      .catch(() => {}); // the project request above shows the error
  }, [id]);

  // Reload the board when a filter changes (typing is debounced) or after a change
  useEffect(() => {
    let ignore = false;
    const timer = setTimeout(() => {
      api.get(`/projects/${id}/tasks`, { params: toParams(search, priority, assignee) })
        .then((res) => {
          if (ignore) return;
          setTasks(res.data.items);
          setTotal(res.data.total);
          setPage(1);
          setPages(res.data.pages);
        })
        .catch((err) => setError(err.response?.data?.detail || "Failed to load tasks"));
    }, 250);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [id, search, priority, assignee, reloadKey]);

  const reloadTasks = () => setReloadKey((k) => k + 1);

  const loadMembers = () => {
    api.get(`/projects/${id}/members`)
      .then((res) => setMembers(res.data))
      .catch((err) => setError(err.response?.data?.detail || "Failed to load members"));
  };

  const loadMore = () => {
    api.get(`/projects/${id}/tasks`, { params: { ...toParams(search, priority, assignee), page: page + 1 } })
      .then((res) => {
        setTasks((prev) => [...prev, ...res.data.items]);
        setPage(page + 1);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to load more tasks"));
  };

  const openModal = (next) => {
    setModalError("");
    setModal(next);
  };

  // --- Project ---
  const updateProject = (data) =>
    api.put(`/projects/${id}`, data)
      .then((res) => {
        setProject(res.data);
        setModal(null);
        toast("Project updated");
        reloadProjects();
      })
      .catch((err) => setModalError(err.response?.data?.detail || "Failed to update project"));

  const deleteProject = () => {
    if (!window.confirm(`Delete "${project.name}" and all of its tasks? This cannot be undone.`)) return;
    api.delete(`/projects/${id}`)
      .then(() => {
        toast(`Project "${project.name}" deleted`);
        reloadProjects();
        navigate("/projects");
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete project"));
  };

  // --- Members --- (digits are a user ID, anything else is an email)
  const addMember = (e) => {
    e.preventDefault();
    const value = newMember.trim();
    setAdding(true);
    api.post(`/projects/${id}/members`, /^\d+$/.test(value) ? { user_id: Number(value) } : { email: value })
      .then((res) => {
        setNewMember("");
        setError("");
        toast(`${res.data.name} added to the project`);
        loadMembers();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to add member"))
      .finally(() => setAdding(false));
  };

  const removeMember = (member) => {
    if (!window.confirm(`Remove ${member.name}? They lose access to this project and their tasks become unassigned.`)) return;
    api.delete(`/projects/${id}/members/${member.id}`)
      .then(() => {
        toast(`${member.name} removed from the project`);
        if (assignee === String(member.id)) setAssignee("");
        loadMembers();
        reloadTasks();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to remove member"));
  };

  // --- Tasks ---
  const saveTask = (data) => {
    const editing = modal !== "new-task";
    const request = editing ? api.put(`/projects/${id}/tasks/${modal.id}`, data) : api.post(`/projects/${id}/tasks`, data);
    return request
      .then(() => {
        setModal(null);
        toast(editing ? "Task updated" : "Task created");
        reloadTasks();
      })
      .catch((err) => setModalError(err.response?.data?.detail || "Failed to save task"));
  };

  const changeStatus = (task, status) => {
    api.put(`/projects/${id}/tasks/${task.id}`, { status })
      .then(() => {
        setError("");
        toast(`"${task.title}" moved to ${status}`);
        reloadTasks();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to update task"));
  };

  const deleteTask = (task) => {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    api.delete(`/projects/${id}/tasks/${task.id}`)
      .then(() => {
        toast("Task deleted");
        reloadTasks();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete task"));
  };

  if (loadError) {
    return (
      <div className="not-found">
        <p className="banner banner-error">{loadError}</p>
        <Link to="/projects">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <p className="page-loading">Loading project...</p>;

  // The shared list has the latest name and description (it may be edited from the sidebar)
  const shown = projects?.find((p) => p.id === project.id) ?? project;
  const can = (action) => project.allowed_actions?.includes(action);
  const filtering = Boolean(search.trim() || priority || assignee);

  return (
    <div className="project-detail">
      <nav className="breadcrumb"><Link to="/projects">Projects</Link> / <span>{shown.name}</span></nav>
      {error && <p className="banner banner-error">{error}</p>}

      <div className="project-header">
        <div className="project-info">
          <h2>{shown.name} — Tasks</h2>
          {shown.description && <p className="muted">{shown.description}</p>}
          <div className="task-top">
            <span className={`badge badge-${shown.priority.toLowerCase()}`}>{shown.priority} priority</span>
            {shown.due_date && <span className="due">Due {formatDay(shown.due_date)}</span>}
          </div>
        </div>
        <div className="project-header-actions">
          {can("project:update") && <button type="button" className="btn" onClick={() => openModal("project")}>Edit project</button>}
          {can("project:delete") && <button type="button" className="btn btn-danger-text" onClick={deleteProject}>Delete project</button>}
          {can("task:create") && <button type="button" className="btn btn-primary" onClick={() => openModal("new-task")}>Create Task</button>}
        </div>
      </div>

      <section className="members" aria-label="Project members">
        <ul className="member-list">
          {members.map((m) => (
            <li key={m.id} className="member" title={m.email}>
              <span className="avatar">{m.name.charAt(0).toUpperCase()}</span>
              {m.name}
              {m.id === project.owner_id && <span className="muted">Owner</span>}
              {can("project:remove_member") && m.id !== project.owner_id && <button type="button" className="btn-icon" aria-label={`Remove ${m.name}`} onClick={() => removeMember(m)}>×</button>}
            </li>
          ))}
        </ul>
        {can("project:add_member") && (
          <form className="inline-form member-form" onSubmit={addMember}>
            <input placeholder="Email or User ID" value={newMember} onChange={(e) => setNewMember(e.target.value)} required />
            <button type="submit" className="btn btn-primary" disabled={adding}>{adding ? "Adding..." : "Add member"}</button>
          </form>
        )}
      </section>

      <div className="search-bar">
        <input type="search" placeholder="Search title or description" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          <option>High</option>
          <option>Medium</option>
          <option>Low</option>
        </select>
        <select aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">All assignees</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </div>
      {filtering && tasks && <p className="muted board-summary">{total} matching {total === 1 ? "task" : "tasks"}</p>}

      {tasks === null && <p className="page-loading">Loading tasks...</p>}
      {tasks && (
        <div className="board">
          {STATUSES.map((col) => {
            const columnTasks = tasks.filter((t) => t.status === col);
            return (
              <section key={col} className="column" aria-label={col}>
                <h3>{col} <span className="count">{columnTasks.length}</span></h3>
                {columnTasks.map((t) => (
                  <TaskCard key={t.id} task={t} assignee={members.find((m) => m.id === t.assignee_id)} onStatusChange={changeStatus} onEdit={openModal} onDelete={deleteTask} />
                ))}
                {columnTasks.length === 0 && <p className="empty">{filtering ? "No matching tasks" : "No tasks"}</p>}
              </section>
            );
          })}
        </div>
      )}
      {page < pages && (
        <div className="load-more">
          <span className="muted">Showing {tasks.length} of {total} tasks</span>
          <button type="button" className="btn" onClick={loadMore}>Load more</button>
        </div>
      )}

      {modal === "project" && (
        <Modal title="Edit project" error={modalError} onClose={() => setModal(null)}>
          <ProjectForm project={shown} onSubmit={updateProject} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal && modal !== "project" && (
        <Modal title={modal === "new-task" ? "New task" : "Edit task"} error={modalError} onClose={() => setModal(null)}>
          <TaskForm task={modal === "new-task" ? null : modal} members={members} onSubmit={saveTask} onCancel={() => setModal(null)} />
        </Modal>
      )}
    </div>
  );
}
