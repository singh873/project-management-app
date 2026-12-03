import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import api from "../api";
import EditIcon from "../components/EditIcon";
import Modal from "../components/Modal";
import ProjectForm from "../components/ProjectForm";
import TrashIcon from "../components/TrashIcon";
import { useToast } from "../components/toast-context";
import { formatDateTime } from "../utils/dates";
import "../style/Projects.css";

const PAGE_SIZE = 20;

// /projects: search and pages come from GET /projects. Changes also refresh the sidebar.
export default function ProjectsPage() {
  const { reloadProjects } = useOutletContext();
  const [projects, setProjects] = useState(null); // null while loading
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState("");
  const toast = useToast();
  const searching = Boolean(search.trim());

  // Reload when the search changes (debounced) or after a change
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
  }, [search, reloadKey]);

  const refresh = () => {
    setReloadKey((k) => k + 1);
    reloadProjects();
  };

  const loadMore = () => {
    api.get("/projects", { params: { q: search.trim() || undefined, limit: PAGE_SIZE, page: page + 1 } })
      .then((res) => {
        setProjects((prev) => [...prev, ...res.data.items]);
        setPage(page + 1);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to load more projects"));
  };

  const create = (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    api.post("/projects", { name: name.trim(), description })
      .then((res) => {
        setName("");
        setDescription("");
        setSearch("");
        toast(`Project "${res.data.name}" created`);
        refresh();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to create project"))
      .finally(() => setSaving(false));
  };

  const update = (data) =>
    api.put(`/projects/${editing.id}`, data)
      .then(() => {
        setEditing(null);
        toast("Project updated");
        refresh();
      })
      .catch((err) => setEditError(err.response?.data?.detail || "Failed to update project"));

  const remove = (project) => {
    if (!window.confirm(`Delete "${project.name}" and all of its tasks? This cannot be undone.`)) return;
    api.delete(`/projects/${project.id}`)
      .then(() => {
        toast(`Project "${project.name}" deleted`);
        refresh();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete project"));
  };

  const openEdit = (project) => {
    setEditError("");
    setEditing(project);
  };

  return (
    <div className="projects-page">
      <div className="page-header">
        <h2>Projects</h2>
        {projects && <span className="muted">{searching ? `${total} matching` : `${total} ${total === 1 ? "project" : "projects"}`}</span>}
      </div>
      {error && <p className="banner banner-error">{error}</p>}

      <form className="create-project" onSubmit={create}>
        <input placeholder="New project name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} required />
        <input placeholder="Description (optional)" maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Creating..." : "Create project"}</button>
      </form>

      <div className="search-bar">
        <input type="search" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {projects === null && <p className="page-loading">Loading projects...</p>}
      {projects?.length === 0 && <p className="empty">{searching ? "No matching projects" : "No projects yet. Create your first project above."}</p>}
      <ul className="project-grid">
        {projects?.map((p) => (
          <li key={p.id} className="project-card">
            <h3><Link to={`/projects/${p.id}`}>{p.name}</Link></h3>
            {p.description && <p className="project-desc">{p.description}</p>}
            <p className="muted project-meta">Created {formatDateTime(p.created_at)}</p>
            <div className="project-card-actions">
              {p.allowed_actions?.includes("project:update") && <button type="button" className="btn btn-small" onClick={() => openEdit(p)}><EditIcon /> Edit</button>}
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

      {editing && (
        <Modal title="Edit project" error={editError} onClose={() => setEditing(null)}>
          <ProjectForm project={editing} onSubmit={update} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
