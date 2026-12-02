import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import api from "../api";
import MembersPanel from "../components/MembersPanel";
import Modal from "../components/Modal";
import ProjectForm from "../components/ProjectForm";
import SearchBar from "../components/SearchBar";
import { Button, PageLoading, Spinner } from "../components/Spinner";
import TaskCard from "../components/TaskCard";
import TaskForm from "../components/TaskForm";
import { useToast } from "../components/toast-context";
import useConfirm from "../hooks/useConfirm";
import formatError from "../utils/formatError";
import can from "../utils/permissions";
import { STATUSES } from "../utils/statuses";

const PRIORITY_OPTIONS = [{ value: "", label: "All" }, ...["Low", "Medium", "High"].map((p) => ({ value: p, label: p }))];
const NO_FILTERS = { search: "", priority: "", assignee: "" };
const BOARD_PAGE_SIZE = 50;
const NO_PAGING = { total: 0, pages: 0, loaded: 0 };

// /projects/:id — project header, members and the Kanban board. Search, filters and pages run on the server.
export default function ProjectDetailPage({ id }) {
  const projectId = Number(id);
  const validId = Number.isInteger(projectId) && projectId > 0;
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const { projects, reloadProjects } = useOutletContext();

  const [loadedProject, setLoadedProject] = useState(null);
  const [loadError, setLoadError] = useState(validId ? "" : "Project not found");
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState([]); // the loaded pages of tasks
  const [taskPaging, setTaskPaging] = useState(NO_PAGING);
  const [boardStatus, setBoardStatus] = useState("loading"); // loading | ready
  const [loadingMore, setLoadingMore] = useState(false);
  const [boardBusy, setBoardBusy] = useState(false); // a reload is in progress
  const [taskFilters, setTaskFilters] = useState(NO_FILTERS);
  const [modal, setModal] = useState(null); // { type: "project" } or { type: "task", task? }
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const taskRequest = useRef(0); // ignores responses that a newer request has replaced

  // Runs an API call and shows the red banner if it fails. Returns true on success.
  const runApi = useCallback(async (call, fallback, showError = setError) => {
    try {
      await call();
      return true;
    } catch (err) {
      showError(formatError(err, fallback));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    Promise.all([api.get(`/projects/${projectId}`), api.get(`/projects/${projectId}/members`)])
      .then(([p, m]) => {
        if (cancelled) return;
        setLoadedProject(p.data);
        setMembers(m.data);
      })
      .catch((err) => { if (!cancelled) setLoadError(formatError(err, "Failed to load the project")); });
    return () => { cancelled = true; };
  }, [projectId, validId]);

  // The shared list (also shown in the sidebar) has the latest name and description
  const project = (loadedProject && projects?.find((p) => p.id === loadedProject.id)) ?? loadedProject;

  const fetchMembers = () =>
    runApi(async () => setMembers((await api.get(`/projects/${projectId}/members`)).data), "Failed to load members");

  // Loads the first `pageCount` pages of the board with the given filters
  const loadTasks = useCallback(async (filters, pageCount = 1) => {
    const request = ++taskRequest.current;
    const params = { limit: BOARD_PAGE_SIZE };
    if (filters.search.trim()) params.q = filters.search.trim();
    if (filters.priority) params.priority = filters.priority;
    if (filters.assignee) params.assignee_id = filters.assignee;
    setBoardBusy(true);
    await runApi(async () => {
      const responses = await Promise.all(
        Array.from({ length: pageCount }, (_, i) =>
          api.get(`/projects/${projectId}/tasks`, { params: { ...params, page: i + 1 } })
        )
      );
      if (request !== taskRequest.current) return;
      const last = responses[responses.length - 1].data;
      setTasks(responses.flatMap((r) => r.data.items));
      setTaskPaging({ total: last.total, pages: last.pages, loaded: pageCount });
      setBoardStatus("ready");
    }, "Failed to load tasks");
    if (request === taskRequest.current) setBoardBusy(false);
  }, [projectId, runApi]);

  // Falls back to "All" if the chosen member has been removed from the project
  const assigneeFilter = members.some((m) => String(m.id) === taskFilters.assignee) ? taskFilters.assignee : "";
  const boardFilters = { ...taskFilters, assignee: assigneeFilter };
  const filtersActive = Boolean(taskFilters.search.trim() || taskFilters.priority || assigneeFilter);
  const projectLoaded = Boolean(project);

  // Reload the board when a filter changes. Typing is debounced.
  useEffect(() => {
    if (!projectLoaded) return;
    const timer = setTimeout(
      () => loadTasks({ search: taskFilters.search, priority: taskFilters.priority, assignee: assigneeFilter }),
      250
    );
    return () => clearTimeout(timer);
  }, [projectLoaded, taskFilters.search, taskFilters.priority, assigneeFilter, loadTasks]);

  // Reloads the pages already shown, after a change
  const reloadTasks = () => loadTasks(boardFilters, Math.max(1, taskPaging.loaded));

  const setFilter = (key) => (value) => setTaskFilters((prev) => ({ ...prev, [key]: value }));

  // --- Project ---
  const openModal = (next) => {
    setModalError("");
    setModal(next);
  };

  const updateProject = async (data) => {
    const ok = await runApi(async () => {
      setLoadedProject((await api.put(`/projects/${projectId}`, data)).data);
      reloadProjects();
    }, "Failed to update project", setModalError);
    if (!ok) return;
    setModal(null);
    toast("Project updated");
  };

  const deleteProject = () =>
    confirm({
      title: "Delete project?",
      message: `"${project.name}" and all of its tasks will be deleted. This cannot be undone.`,
      confirmLabel: "Delete project",
      action: async () => {
        await api.delete(`/projects/${projectId}`);
        toast(`Project "${project.name}" deleted`);
        reloadProjects();
        navigate("/projects");
      },
    });

  // --- Members ---
  // body is { email } or { user_id }
  const addMember = async (body) => {
    setError("");
    let added = null;
    const ok = await runApi(async () => {
      added = (await api.post(`/projects/${projectId}/members`, body)).data;
    }, "Failed to add member");
    if (!ok) return false;
    toast(`${added.name} added to the project`);
    fetchMembers();
    return true;
  };

  const removeMember = (member) =>
    confirm({
      title: "Remove member?",
      message: `${member.name} will lose access to this project, and their tasks here will become unassigned.`,
      confirmLabel: "Remove member",
      action: async () => {
        await api.delete(`/projects/${projectId}/members/${member.id}`);
        toast(`${member.name} removed from the project`);
        fetchMembers();
        reloadTasks();
      },
    });

  // --- Tasks ---
  const saveTask = async (data) => {
    const editing = Boolean(modal.task);
    const ok = await runApi(
      () => (editing ? api.put(`/projects/${projectId}/tasks/${modal.task.id}`, data) : api.post(`/projects/${projectId}/tasks`, data)),
      editing ? "Failed to update task" : "Failed to create task",
      setModalError
    );
    if (!ok) return;
    if (!editing) setTaskFilters(NO_FILTERS); // make sure the new task is visible
    setModal(null);
    toast(editing ? "Task updated" : "Task created");
    reloadTasks();
  };

  const updateTaskStatus = async (task, status) => {
    setError("");
    const ok = await runApi(() => api.put(`/projects/${projectId}/tasks/${task.id}`, { status }), "Failed to update task");
    if (!ok) return;
    toast(`"${task.title}" moved to ${status}`);
    reloadTasks();
  };

  const deleteTask = (task) =>
    confirm({
      title: "Delete task?",
      message: `"${task.title}" will be deleted. This cannot be undone.`,
      confirmLabel: "Delete task",
      action: async () => {
        await api.delete(`/projects/${projectId}/tasks/${task.id}`);
        toast("Task deleted");
        reloadTasks();
      },
    });

  const loadMore = async () => {
    setLoadingMore(true);
    await loadTasks(boardFilters, taskPaging.loaded + 1);
    setLoadingMore(false);
  };

  if (loadError) {
    return (
      <div className="not-found">
        <div className="banner banner-error" role="alert">{loadError}</div>
        <Link to="/projects">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <PageLoading text="Loading project..." />;

  return (
    <div className="project-detail">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/projects">Projects</Link> <span aria-hidden="true">/</span> <span>{project.name}</span>
      </nav>
      {error && <div className="banner banner-error" role="alert">{error}</div>}

      <div className="project-header">
        <div className="project-info">
          <h2>{project.name} — Tasks</h2>
          {project.description && <p className="muted">{project.description}</p>}
        </div>
        <div className="project-header-actions">
          {can(project, "project:update") && <button type="button" className="btn" onClick={() => openModal({ type: "project" })}>Edit project</button>}
          {can(project, "project:delete") && <button type="button" className="btn btn-danger-text" onClick={deleteProject}>Delete project</button>}
        </div>
      </div>

      <MembersPanel
        members={members}
        ownerId={project.owner_id}
        canAdd={can(project, "project:add_member")}
        canRemove={can(project, "project:remove_member")}
        onAdd={addMember}
        onRemove={removeMember}
      />

      {can(project, "task:create") && (
        <div className="add-task">
          <button type="button" className="btn btn-primary" onClick={() => openModal({ type: "task" })}>Create Task</button>
        </div>
      )}

      <SearchBar
        value={taskFilters.search}
        onChange={setFilter("search")}
        placeholder="Search title or description"
        label="Search tasks"
        filters={[
          { label: "Priority", value: taskFilters.priority, onChange: setFilter("priority"), options: PRIORITY_OPTIONS },
          {
            label: "Assignee",
            value: assigneeFilter,
            onChange: setFilter("assignee"),
            options: [{ value: "", label: "All" }, ...members.map((m) => ({ value: String(m.id), label: m.name }))],
          },
        ]}
      />

      {boardStatus === "ready" && (filtersActive || boardBusy) && (
        <p className="muted board-summary">
          {filtersActive && `${taskPaging.total} matching ${taskPaging.total === 1 ? "task" : "tasks"}`}
          {boardBusy && <span className="board-busy" role="status"><Spinner small /> Updating...</span>}
        </p>
      )}

      {boardStatus === "loading" ? (
        <PageLoading text="Loading tasks..." />
      ) : (
        <div className="board">
          {STATUSES.map((col) => {
            const columnTasks = tasks.filter((t) => t.status === col);
            return (
              <section key={col} className={`column column-${col.toLowerCase().replace(" ", "-")}`} aria-label={col}>
                <h3>{col} <span className="count">{columnTasks.length}</span></h3>
                {columnTasks.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    assignee={members.find((m) => m.id === t.assignee_id)}
                    onStatusChange={updateTaskStatus}
                    onEdit={(task) => openModal({ type: "task", task })}
                    onDelete={deleteTask}
                  />
                ))}
                {columnTasks.length === 0 && <p className="empty">{filtersActive ? "No matching tasks" : "No tasks"}</p>}
              </section>
            );
          })}
        </div>
      )}
      {taskPaging.loaded < taskPaging.pages && (
        <div className="load-more">
          <span className="muted">Showing {tasks.length} of {taskPaging.total} tasks</span>
          <Button loading={loadingMore} onClick={loadMore}>Load more</Button>
        </div>
      )}

      {modal?.type === "project" && (
        <Modal title="Edit project" error={modalError} onClose={() => setModal(null)}>
          <ProjectForm project={project} onSubmit={updateProject} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === "task" && (
        <Modal title={modal.task ? "Edit task" : "New task"} error={modalError} onClose={() => setModal(null)}>
          <TaskForm task={modal.task} members={members} onSubmit={saveTask} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}
