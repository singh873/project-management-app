import { useCallback, useEffect, useRef, useState } from "react";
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
import can from "../utils/permissions";
import { collectErrors, description as checkDescription, fieldProps, maxLength, required } from "../utils/validation";
import "../style/Projects.css";

const PAGE_SIZE = 20;
const EMPTY = { status: "loading", items: [], total: 0, page: 0, pages: 0 };

// /projects: search and pages come from GET /api/projects. Changes also refresh the sidebar list.
export default function ProjectsPage() {
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const { reloadProjects } = useOutletContext();
  const [list, setList] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState("");
  const request = useRef(0); // ignores responses that a newer request has replaced

  // Loads pages 1..pageCount for the search text
  const load = useCallback(async (q, pageCount = 1) => {
    const id = ++request.current;
    const params = { limit: PAGE_SIZE };
    if (q.trim()) params.q = q.trim();
    try {
      const responses = await Promise.all(
        Array.from({ length: pageCount }, (_, i) => api.get("/projects", { params: { ...params, page: i + 1 } }))
      );
      if (id !== request.current) return;
      const last = responses[responses.length - 1].data;
      setList({ status: "ready", items: responses.flatMap((r) => r.data.items), total: last.total, page: pageCount, pages: last.pages });
    } catch (err) {
      if (id !== request.current) return;
      setList((prev) => ({ ...prev, status: "ready" }));
      setError(formatError(err, "Failed to load projects"));
    }
  }, []);

  // Typing is debounced so each keystroke is not a request
  useEffect(() => {
    const timer = setTimeout(() => load(search), 250);
    return () => clearTimeout(timer);
  }, [search, load]);

  // After a change: reload the pages shown here, and the sidebar
  const refresh = () => {
    load(search, Math.max(1, list.page));
    reloadProjects();
  };

  const loadMore = async () => {
    setLoadingMore(true);
    await load(search, list.page + 1);
    setLoadingMore(false);
  };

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
      setName("");
      setDescription("");
      toast(`Project "${res.data.name}" created`);
      if (search) {
        setSearch(""); // the search effect reloads the list, so the new project is visible
        reloadProjects();
      } else {
        refresh();
      }
    } catch (err) {
      setError(formatError(err, "Failed to create project"));
    }
    setCreating(false);
  };

  const updateProject = async (data) => {
    setEditError("");
    try {
      await api.put(`/projects/${editing.id}`, data);
      setEditing(null);
      toast("Project updated");
      refresh();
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
        toast(`Project "${project.name}" deleted`);
        refresh();
      },
    });

  const searching = Boolean(search.trim());
  const ready = list.status === "ready";

  return (
    <div className="projects-page">
      <div className="page-header">
        <h2>Projects</h2>
        {ready && (
          <span className="muted">
            {searching ? `${list.total} matching` : `${list.total} ${list.total === 1 ? "project" : "projects"}`}
          </span>
        )}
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

      {(searching || list.total > 0) && <SearchBar value={search} onChange={setSearch} placeholder="Search projects" />}

      {list.status === "loading" && <PageLoading text="Loading projects..." />}
      {ready && list.total === 0 && !error && (
        <p className="empty">{searching ? "No matching projects" : "No projects yet. Create your first project above."}</p>
      )}

      <ul className="project-grid">
        {list.items.map((p) => (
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
      {ready && list.page < list.pages && (
        <div className="load-more">
          <span className="muted">Showing {list.items.length} of {list.total}</span>
          <Button loading={loadingMore} onClick={loadMore}>Load more</Button>
        </div>
      )}

      {editing && (
        <Modal title="Edit project" error={editError} onClose={() => setEditing(null)}>
          <ProjectForm project={editing} onSubmit={updateProject} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}
