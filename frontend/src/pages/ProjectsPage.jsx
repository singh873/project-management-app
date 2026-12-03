import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import api from "../api";
import EditIcon from "../components/EditIcon";
import Modal from "../components/Modal";
import ProjectForm from "../components/ProjectForm";
import TrashIcon from "../components/TrashIcon";
import { useToast } from "../components/toast-context";
import { formatDateTime, formatDay } from "../utils/dates";
import "../style/Projects.css";

const PAGE_SIZE = 20;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// /projects: search and pages come from GET /projects. Any change, here or in the sidebar,
// reloads the shared list in AppLayout, and this page reloads with it.
export default function ProjectsPage() {
  const { projects: sharedProjects, reloadProjects } = useOutletContext();
  const [projects, setProjects] = useState(null); // null while loading
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // "new" or the project being edited
  const [modalError, setModalError] = useState("");
  const toast = useToast();
  const searching = Boolean(search.trim());

  // Reload when the search changes (debounced) or the shared list was reloaded after a change
  useEffect(() => {
    let ignore = false;
    const timer = setTimeout(() => {
      api.get("/projects", { params: { q: search.trim() || undefined, limit: PAGE_SIZE } })
        .then((res) => {
          if (ignore) return;
          setProjects(res.data.items);
          setTotal(res.data.total);
          setPage(1);
          setPages(res.data.pages);
        })
        .catch((err) => setError(err.response?.data?.detail || "Failed to load projects"));
    }, 250);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [search, sharedProjects]);

  const loadMore = () => {
    api.get("/projects", { params: { q: search.trim() || undefined, limit: PAGE_SIZE, page: page + 1 } })
      .then((res) => {
        setProjects((prev) => [...prev, ...res.data.items]);
        setPage(page + 1);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to load more projects"));
  };

  const save = (data) => {
    const creating = modal === "new";
    const request = creating ? api.post("/projects", data) : api.put(`/projects/${modal.id}`, data);
    return request
      .then((res) => {
        setModal(null);
        if (creating) setSearch("");
        toast(creating ? `Project "${res.data.name}" created` : "Project updated");
        reloadProjects();
      })
      .catch((err) => setModalError(err.response?.data?.detail || "Failed to save project"));
  };

  const remove = (project) => {
    if (!window.confirm(`Delete "${project.name}" and all of its tasks? This cannot be undone.`)) return;
    api.delete(`/projects/${project.id}`)
      .then(() => {
        toast(`Project "${project.name}" deleted`);
        reloadProjects();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete project"));
  };

  const openModal = (next) => {
    setModalError("");
    setModal(next);
  };

  return (
    <div className="projects-page">
      <div className="page-header">
        <h2>Projects</h2>
        {projects && <span className="muted">{searching ? `${total} matching` : `${total} ${total === 1 ? "project" : "projects"}`}</span>}
        <button type="button" className="btn btn-primary page-header-action" onClick={() => openModal("new")}>Create project</button>
      </div>
      {error && <p className="banner banner-error">{error}</p>}

      <div className="search-bar">
        <input type="search" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {projects === null && <p className="page-loading">Loading projects...</p>}
      {projects?.length === 0 && <p className="empty">{searching ? "No matching projects" : "No projects yet. Use \"Create project\" to add your first one."}</p>}
      <ul className="project-grid">
        {projects?.map((p) => (
          <li key={p.id} className="project-card">
            <div className="task-top">
              <span className={`badge badge-${p.priority.toLowerCase()}`}>{p.priority}</span>
              {p.due_date && <span className="due">Due {formatDay(p.due_date)}</span>}
            </div>
            <h3><Link to={`/projects/${p.id}`}>{p.name}</Link></h3>
            {p.description && <p className="project-desc">{p.description}</p>}
            <p className="project-owner">Owner: {p.owner_name}</p>
            <p className="muted project-meta">{plural(p.member_count, "member")} · {plural(p.task_count, "task")} · Created {formatDateTime(p.created_at)}</p>
            <div className="project-card-actions">
              {p.allowed_actions?.includes("project:update") && <button type="button" className="btn btn-small" onClick={() => openModal(p)}><EditIcon /> Edit</button>}
              {p.allowed_actions?.includes("project:delete") && <button type="button" className="btn btn-small btn-danger-text" onClick={() => remove(p)}><TrashIcon /> Delete</button>}
            </div>
          </li>
        ))}
      </ul>
      {page < pages && (
        <div className="load-more">
          <span className="muted">Showing {projects.length} of {total}</span>
          <button type="button" className="btn" onClick={loadMore}>Load more</button>
        </div>
      )}

      {modal && (
        <Modal title={modal === "new" ? "New project" : "Edit project"} error={modalError} onClose={() => setModal(null)}>
          <ProjectForm project={modal === "new" ? null : modal} onSubmit={save} onCancel={() => setModal(null)} />
        </Modal>
      )}
    </div>
  );
}
