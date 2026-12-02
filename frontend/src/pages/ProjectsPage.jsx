import { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import api from "../api";
import EditIcon from "../components/EditIcon";
import FieldError from "../components/FieldError";
import Modal from "../components/Modal";
import ProjectForm from "../components/ProjectForm";
import SearchBar from "../components/SearchBar";
import { Button, PageLoading } from "../components/Spinner";
import { useToast } from "../components/toast-context";
import TrashIcon from "../components/TrashIcon";
import useConfirm from "../hooks/useConfirm";
import { formatDateTime } from "../utils/dates";
import formatError from "../utils/formatError";
import matches from "../utils/matches";
import can from "../utils/permissions";
import { collectErrors, description as checkDescription, fieldProps, maxLength, required } from "../utils/validation";
import "../style/Projects.css";

export default function ProjectsPage() {
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const { projects, reloadProjects } = useOutletContext(); // shared with the sidebar; null while loading
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState("");

  const createProject = async (e) => {
    e.preventDefault();
    if (creating) return;
    const found = collectErrors({ name: required(name, "Project name") || maxLength(name, 150, "Project name"), description: checkDescription(description) });
    setErrors(found);
    if (Object.keys(found).length) return;
    setCreating(true);
    setError("");
    try {
      const res = await api.post("/projects", { name: name.trim(), description });
      await reloadProjects();
      setName("");
      setDescription("");
      setSearch(""); // make sure the new project is visible
      toast(`Project "${res.data.name}" created`);
    } catch (err) {
      setError(formatError(err, "Failed to create project"));
    }
    setCreating(false);
  };

  const updateProject = async (data) => {
    setEditError("");
    try {
      await api.put(`/projects/${editing.id}`, data);
      reloadProjects();
      setEditing(null);
      toast("Project updated");
    } catch (err) {
      setEditError(formatError(err, "Failed to update project"));
    }
  };

  const deleteProject = (project) =>
    confirm({
      title: "Delete project?",
      message: `"${project.name}" and all of its tasks will be deleted. This cannot be undone.`,
      confirmLabel: "Delete project",
      action: async () => {
        await api.delete(`/projects/${project.id}`);
        reloadProjects();
        toast(`Project "${project.name}" deleted`);
      },
    });

  const visible = (projects ?? []).filter((p) => matches(p.name, search) || matches(p.description, search));

  return (
    <div className="projects-page">
      <div className="page-header">
        <h2>Projects</h2>
        {projects && <span className="muted">{projects.length} {projects.length === 1 ? "project" : "projects"}</span>}
      </div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}

      <form className="create-project" onSubmit={createProject} noValidate aria-label="Create project">
        <div className="field-stack">
          <input
            {...fieldProps("new-project-name", errors.name)}
            placeholder="New project name"
            aria-label="New project name"
            value={name}
            onChange={(e) => { setName(e.target.value); setErrors({}); }}
          />
          <FieldError id="new-project-name" message={errors.name} />
        </div>
        <div className="field-stack">
          <input
            {...fieldProps("new-project-description", errors.description)}
            placeholder="Description (optional)"
            aria-label="New project description"
            value={description}
            onChange={(e) => { setDescription(e.target.value); setErrors({}); }}
          />
          <FieldError id="new-project-description" message={errors.description} />
        </div>
        <Button type="submit" className="btn btn-primary" loading={creating}>Create project</Button>
      </form>

      {projects?.length > 0 && <SearchBar value={search} onChange={setSearch} placeholder="Search projects" />}

      {projects === null && <PageLoading text="Loading projects..." />}
      {projects?.length === 0 && !error && (
        <p className="empty">No projects yet. Create your first project above.</p>
      )}
      {projects?.length > 0 && visible.length === 0 && <p className="empty">No matching projects</p>}

      <ul className="project-grid">
        {visible.map((p) => (
          <li key={p.id} className="project-card">
            <h3><Link to={`/projects/${p.id}`}>{p.name}</Link></h3>
            {p.description && <p className="project-desc">{p.description}</p>}
            <p className="muted project-meta">Created {formatDateTime(p.created_at)}</p>
            {(can(p, "project:update") || can(p, "project:delete")) && (
              <div className="project-card-actions">
                {can(p, "project:update") && (
                  <button type="button" className="btn btn-small" aria-label={`Edit project ${p.name}`} onClick={() => { setEditError(""); setEditing(p); }}>
                    <EditIcon /> Edit
                  </button>
                )}
                {can(p, "project:delete") && (
                  <button type="button" className="btn btn-small btn-danger-text" aria-label={`Delete project ${p.name}`} onClick={() => deleteProject(p)}>
                    <TrashIcon /> Delete
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {editing && (
        <Modal title="Edit project" error={editError} onClose={() => setEditing(null)}>
          <ProjectForm project={editing} onSubmit={updateProject} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}
