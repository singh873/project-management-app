import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import EditIcon from "./EditIcon";
import Modal from "./Modal";
import ProjectForm from "./ProjectForm";
import TrashIcon from "./TrashIcon";
import { useToast } from "./toast-context";

// Left sidebar: Overview link, quick create, search and the project list with edit/delete
export default function ProjectSidebar({ projects, total, reload }) {
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const create = (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    api.post("/projects", { name: name.trim() })
      .then((res) => {
        setName("");
        setSearch("");
        toast(`Project "${res.data.name}" created`);
        reload();
        navigate(`/projects/${res.data.id}`);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to create project"))
      .finally(() => setSaving(false));
  };

  const update = (data) =>
    api.put(`/projects/${editing.id}`, data)
      .then(() => {
        setEditing(null);
        toast("Project updated");
        reload();
      })
      .catch((err) => setEditError(err.response?.data?.detail || "Failed to update project"));

  const remove = (project) => {
    if (!window.confirm(`Delete "${project.name}" and all of its tasks? This cannot be undone.`)) return;
    api.delete(`/projects/${project.id}`)
      .then(() => {
        toast(`Project "${project.name}" deleted`);
        if (location.pathname === `/projects/${project.id}`) navigate("/projects");
        reload();
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to delete project"));
  };

  const openEdit = (project) => {
    setEditError("");
    setEditing(project);
  };

  const visible = (projects ?? []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <aside className="sidebar" aria-label="Projects">
      <NavLink to="/" end className="overview-link">Overview</NavLink>
      <div className="sidebar-heading">
        <h2>Projects</h2>
        <Link to="/projects">View all</Link>
      </div>
      {error && <p className="banner banner-error">{error}</p>}
      <form className="inline-form sidebar-create" onSubmit={create}>
        <input placeholder="New project name" maxLength={150} value={name} onChange={(e) => setName(e.target.value)} required />
        <button type="submit" className="btn btn-primary" disabled={saving}>Add</button>
      </form>
      <input type="search" className="sidebar-search" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
      {projects === null && <p className="page-loading">Loading...</p>}
      <ul className="project-list">
        {visible.map((p) => (
          <li key={p.id}>
            <NavLink to={`/projects/${p.id}`} className="project-name">{p.name}</NavLink>
            {p.allowed_actions?.includes("project:update") && <button type="button" className="btn-icon project-action project-edit" title="Edit project" onClick={() => openEdit(p)}><EditIcon /></button>}
            {p.allowed_actions?.includes("project:delete") && <button type="button" className="btn-icon project-action" title="Delete project" onClick={() => remove(p)}><TrashIcon /></button>}
          </li>
        ))}
      </ul>
      {projects?.length === 0 && <p className="empty">No projects yet</p>}
      {projects?.length > 0 && visible.length === 0 && <p className="empty">No matching projects</p>}
      {projects && total > projects.length && <p className="muted sidebar-more">Showing {projects.length} of {total}. <Link to="/projects">See all projects</Link></p>}

      {editing && (
        <Modal title="Edit project" error={editError} onClose={() => setEditing(null)}>
          <ProjectForm project={editing} onSubmit={update} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </aside>
  );
}
