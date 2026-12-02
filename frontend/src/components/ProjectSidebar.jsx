import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import EditIcon from "./EditIcon";
import FieldError from "./FieldError";
import Modal from "./Modal";
import ProjectForm from "./ProjectForm";
import SearchBar from "./SearchBar";
import { Button, PageLoading } from "./Spinner";
import { useToast } from "./toast-context";
import TrashIcon from "./TrashIcon";
import useConfirm from "../hooks/useConfirm";
import formatError from "../utils/formatError";
import matches from "../utils/matches";
import can from "../utils/permissions";
import { fieldProps, maxLength, required } from "../utils/validation";

// Left sidebar: Overview link, create a project, search, and the project list with edit/delete.
// `projects` is shared with the pages through AppLayout; reload() refreshes it everywhere.
export default function ProjectSidebar({ projects, total, error, reload }) {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState("");

  const create = async (e) => {
    e.preventDefault();
    if (creating) return;
    const message = required(name, "Project name") || maxLength(name, 150, "Project name");
    setNameError(message);
    if (message) return;
    setCreating(true);
    setCreateError("");
    try {
      const res = await api.post("/projects", { name: name.trim() });
      setName("");
      setSearch(""); // make sure the new project is visible
      toast(`Project "${res.data.name}" created`);
      await reload();
      navigate(`/projects/${res.data.id}`);
    } catch (err) {
      setCreateError(formatError(err, "Failed to create project"));
    }
    setCreating(false);
  };

  const update = async (data) => {
    setEditError("");
    try {
      await api.put(`/projects/${editing.id}`, data);
      setEditing(null);
      toast("Project updated");
      reload();
    } catch (err) {
      setEditError(formatError(err, "Failed to update project"));
    }
  };

  const remove = (project) =>
    confirm({
      title: "Delete project?",
      message: `"${project.name}" and all of its tasks will be deleted. This cannot be undone.`,
      confirmLabel: "Delete project",
      action: async () => {
        await api.delete(`/projects/${project.id}`);
        toast(`Project "${project.name}" deleted`);
        if (location.pathname === `/projects/${project.id}`) navigate("/projects");
        reload();
      },
    });

  const visible = (projects ?? []).filter((p) => matches(p.name, search));

  return (
    <aside className="sidebar" aria-label="Projects">
      <NavLink to="/" end className="overview-link">Overview</NavLink>
      <div className="sidebar-heading">
        <h2>Projects</h2>
        <Link to="/projects">View all</Link>
      </div>
      {(error || createError) && <div className="banner banner-error" role="alert">{createError || error}</div>}
      <form className="inline-form sidebar-create" onSubmit={create} noValidate>
        <span className="field-stack">
          <input
            {...fieldProps("sidebar-project-name", nameError)}
            placeholder="New project name"
            aria-label="New project name"
            value={name}
            onChange={(e) => { setName(e.target.value); setNameError(""); }}
          />
          <FieldError id="sidebar-project-name" message={nameError} />
        </span>
        <Button type="submit" className="btn btn-primary" loading={creating}>Add</Button>
      </form>
      <SearchBar value={search} onChange={setSearch} placeholder="Search projects" />
      {projects === null && !error && <PageLoading text="Loading..." />}
      <ul className="project-list">
        {visible.map((p) => (
          <li key={p.id}>
            <NavLink to={`/projects/${p.id}`} className="project-name">{p.name}</NavLink>
            {can(p, "project:update") && (
              <button
                type="button"
                className="btn-icon project-action project-edit"
                title="Edit project"
                aria-label={`Edit project ${p.name}`}
                onClick={() => { setEditError(""); setEditing(p); }}
              >
                <EditIcon />
              </button>
            )}
            {can(p, "project:delete") && (
              <button
                type="button"
                className="btn-icon project-action project-delete"
                title="Delete project"
                aria-label={`Delete project ${p.name}`}
                onClick={() => remove(p)}
              >
                <TrashIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
      {projects?.length === 0 && <p className="empty">No projects yet</p>}
      {projects?.length > 0 && visible.length === 0 && <p className="empty">No matching projects</p>}
      {projects && total > projects.length && (
        <p className="muted sidebar-more">Showing {projects.length} of {total}. <Link to="/projects">See all projects</Link></p>
      )}

      {editing && (
        <Modal title="Edit project" error={editError} onClose={() => setEditing(null)}>
          <ProjectForm project={editing} onSubmit={update} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {confirmDialog}
    </aside>
  );
}
