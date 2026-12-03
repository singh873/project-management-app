import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import EditIcon from "./EditIcon";
import Modal from "./Modal";
import ProjectForm from "./ProjectForm";
import TrashIcon from "./TrashIcon";
import { useToast } from "./toast-context";

// Left sidebar: Overview link, a create button, search and the project list with edit/delete
export default function ProjectSidebar({ projects, total, reload }) {
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // "new" or the project being edited
  const [modalError, setModalError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const save = (data) => {
    const creating = modal === "new";
    const request = creating ? api.post("/projects", data) : api.put(`/projects/${modal.id}`, data);
    return request
      .then((res) => {
        setModal(null);
        toast(creating ? `Project "${res.data.name}" created` : "Project updated");
        reload();
        if (creating) {
          setSearch("");
          navigate(`/projects/${res.data.id}`);
        }
      })
      .catch((err) => setModalError(err.response?.data?.detail || "Failed to save project"));
  };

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

  const openModal = (next) => {
    setModalError("");
    setModal(next);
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
      <button type="button" className="btn btn-primary sidebar-create" onClick={() => openModal("new")}>+ New project</button>
      <input type="search" className="sidebar-search" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
      {projects === null && <p className="page-loading">Loading...</p>}
      <ul className="project-list">
        {visible.map((p) => (
          <li key={p.id}>
            <NavLink to={`/projects/${p.id}`} className="project-name">{p.name}</NavLink>
            {p.allowed_actions?.includes("project:update") && <button type="button" className="btn-icon project-action project-edit" title="Edit project" onClick={() => openModal(p)}><EditIcon /></button>}
            {p.allowed_actions?.includes("project:delete") && <button type="button" className="btn-icon project-action" title="Delete project" onClick={() => remove(p)}><TrashIcon /></button>}
          </li>
        ))}
      </ul>
      {projects?.length === 0 && <p className="empty">No projects yet</p>}
      {projects?.length > 0 && visible.length === 0 && <p className="empty">No matching projects</p>}
      {projects && total > projects.length && <p className="muted sidebar-more">Showing {projects.length} of {total}. <Link to="/projects">See all projects</Link></p>}

      {modal && (
        <Modal title={modal === "new" ? "New project" : "Edit project"} error={modalError} onClose={() => setModal(null)}>
          <ProjectForm project={modal === "new" ? null : modal} onSubmit={save} onCancel={() => setModal(null)} />
        </Modal>
      )}
    </aside>
  );
}
