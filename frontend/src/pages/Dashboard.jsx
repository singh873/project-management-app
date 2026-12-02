import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import EditIcon from "../components/EditIcon";
import MembersPanel from "../components/MembersPanel";
import Modal from "../components/Modal";
import Overview from "../components/Overview";
import ProjectForm from "../components/ProjectForm";
import SearchBar from "../components/SearchBar";
import TaskCard from "../components/TaskCard";
import TaskForm from "../components/TaskForm";
import TrashIcon from "../components/TrashIcon";
import formatError from "../utils/formatError";
import matches from "../utils/matches";
import can from "../utils/permissions";
import "../style/App.css";
import "../style/Dashboard.css";

const COLUMNS = ["Todo", "In Progress", "Completed"];
const PRIORITY_OPTIONS = [
  { value: "", label: "All" },
  ...["Low", "Medium", "High"].map((p) => ({ value: p, label: p })),
];
const NO_FILTERS = { search: "", priority: "", assignee: "" };
const BOARD_PAGE_SIZE = 50;
const NO_PAGING = { total: 0, pages: 0, loaded: 0 };

export default function Dashboard() {
  // === 1. STATE VARIABLES ===
  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [overviewVersion, setOverviewVersion] = useState(0); // bump to make the overview reload
  const [tasks, setTasks] = useState([]); // the loaded pages of the selected project's tasks
  const [taskPaging, setTaskPaging] = useState(NO_PAGING);
  const [members, setMembers] = useState([]);
  const [projName, setProjName] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [taskFilters, setTaskFilters] = useState(NO_FILTERS);
  const [modal, setModal] = useState(null); // { type: "project", project } or { type: "task", task? }
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const activeId = useRef(null); // ignores slow responses for a project that is no longer selected
  const projectSearchInput = useRef(null);
  const taskRequest = useRef(0); // ignores responses that a newer request has replaced
  const navigate = useNavigate();

  // Runs an API call and shows the red banner if it fails. Returns true on success.
  const runApi = useCallback(async (call, fallback) => {
    try {
      await call();
      return true;
    } catch (err) {
      setError(formatError(err, fallback));
      return false;
    }
  }, []);

  const clearMessages = () => {
    setMsg("");
    setError("");
  };

  const openModal = (next) => {
    clearMessages();
    setModal(next);
  };

  const closeModal = () => {
    setModal(null);
    setError("");
  };

  // === 2. FETCH PROJECTS FUNCTION (Start) ===
  const fetchProjects = useCallback(async () => {
    await runApi(async () => {
      const res = await api.get("/projects");
      setProjects(res.data);
      setProjectsLoaded(true);
    }, "Failed to load projects");
  }, [runApi]);
  // === FETCH PROJECTS FUNCTION (End) ===

  // === 3. FETCH TASKS & MEMBERS FUNCTIONS (Start) ===
  // Loads the first `pageCount` pages of the board. Search and filters run on the server.
  const loadTasks = useCallback(async (projectId, filters, pageCount = 1) => {
    const request = ++taskRequest.current;
    const params = { limit: BOARD_PAGE_SIZE };
    if (filters.search.trim()) params.q = filters.search.trim();
    if (filters.priority) params.priority = filters.priority;
    if (filters.assignee) params.assignee_id = filters.assignee;
    await runApi(async () => {
      const responses = await Promise.all(
        Array.from({ length: pageCount }, (_, i) =>
          api.get(`/projects/${projectId}/tasks`, { params: { ...params, page: i + 1 } })
        )
      );
      if (request !== taskRequest.current || activeId.current !== projectId) return;
      const last = responses[responses.length - 1].data;
      setTasks(responses.flatMap((r) => r.data.items));
      setTaskPaging({ total: last.total, pages: last.pages, loaded: pageCount });
    }, "Failed to load tasks");
  }, [runApi]);

  // Reloads the pages already shown, after a change
  const reloadTasks = () => loadTasks(selectedProject.id, boardFilters, Math.max(1, taskPaging.loaded));

  const fetchMembers = async (projectId) => {
    await runApi(async () => {
      const res = await api.get(`/projects/${projectId}/members`);
      if (activeId.current === projectId) setMembers(res.data);
    }, "Failed to load members");
  };
  // === FETCH TASKS & MEMBERS FUNCTIONS (End) ===

  // === 4. AUTH CHECK ON PAGE LOAD (Start) ===
  useEffect(() => {
    api.get("/auth/me")
      .then((res) => {
        setUser(res.data);
        fetchProjects();
      })
      .catch((err) => {
        const status = err.response?.status;
        if (status === 401 || status === 403) navigate("/login");
        else setError(formatError(err, "Failed to load your account"));
      });
  }, [navigate, fetchProjects]);
  // === AUTH CHECK ON PAGE LOAD (End) ===

  // === 5. LOGOUT FUNCTION (Start) ===
  const handleLogout = async () => {
    await api.post("/auth/logout").catch(() => {});
    localStorage.removeItem("token");
    navigate("/login");
  };
  // === LOGOUT FUNCTION (End) ===

  // === 6. CREATE & EDIT PROJECT FUNCTIONS (Start) ===
  const createProject = async (e) => {
    e.preventDefault();
    if (!projName.trim()) return;
    clearMessages();
    const ok = await runApi(() => api.post("/projects", { name: projName.trim() }), "Failed to create project");
    if (!ok) return;
    setProjName("");
    setProjectSearch(""); // make sure the new project is visible
    fetchProjects();
  };

  const updateProject = async (data) => {
    clearMessages();
    const ok = await runApi(async () => {
      const res = await api.put(`/projects/${modal.project.id}`, data);
      if (activeId.current === res.data.id) setSelectedProject(res.data);
    }, "Failed to update project");
    if (!ok) return;
    closeModal();
    fetchProjects();
  };
  // === CREATE & EDIT PROJECT FUNCTIONS (End) ===

  // === 7. DELETE PROJECT FUNCTION (Start) ===
  const deleteProject = async (id) => {
    clearMessages();
    const ok = await runApi(() => api.delete(`/projects/${id}`), "Failed to delete project");
    if (!ok) return;
    if (activeId.current === id) {
      activeId.current = null;
      setSelectedProject(null);
      setTasks([]);
      setMembers([]);
    }
    fetchProjects();
    setOverviewVersion((v) => v + 1);
  };
  // === DELETE PROJECT FUNCTION (End) ===

  // === 8. SELECT PROJECT FUNCTION (Start) ===
  const selectProject = (p) => {
    activeId.current = p.id;
    setSelectedProject(p);
    setTasks([]); // avoid showing the previous project's data if loading fails
    setTaskPaging(NO_PAGING);
    setMembers([]);
    setTaskTitle("");
    setTaskFilters(NO_FILTERS);
    clearMessages();
    fetchMembers(p.id); // the tasks load from the effect below
  };

  // Opens a project's board from the overview
  const openProject = async (id) => {
    const known = projects.find((p) => p.id === id);
    if (known) return selectProject(known);
    clearMessages();
    await runApi(async () => {
      const res = await api.get(`/projects/${id}`);
      selectProject(res.data);
    }, "Failed to open project");
  };

  const focusProjects = () => {
    setProjectSearch(""); // show every project
    projectSearchInput.current.focus({ preventScroll: true });
    projectSearchInput.current.closest("aside").scrollIntoView({ block: "nearest" });
  };

  const showOverview = () => {
    activeId.current = null;
    setSelectedProject(null);
    setTasks([]);
    setMembers([]);
    clearMessages();
    fetchProjects();
    setOverviewVersion((v) => v + 1);
  };
  // === SELECT PROJECT FUNCTION (End) ===

  // === 9. ADD & REMOVE MEMBER FUNCTIONS (Start) ===
  const addMember = async (memberId) => {
    clearMessages();
    const ok = await runApi(
      () => api.post(`/projects/${selectedProject.id}/members/${memberId}`),
      "Failed to add member"
    );
    if (!ok) return false;
    setMsg(`User ${memberId} added!`);
    fetchMembers(selectedProject.id);
    return true;
  };

  const removeMember = async (member) => {
    if (!window.confirm(`Remove ${member.name}? Their tasks in this project will become unassigned.`)) return;
    clearMessages();
    const ok = await runApi(
      () => api.delete(`/projects/${selectedProject.id}/members/${member.id}`),
      "Failed to remove member"
    );
    if (!ok) return;
    setMsg(`${member.name} removed.`);
    fetchMembers(selectedProject.id);
    reloadTasks();
  };
  // === ADD & REMOVE MEMBER FUNCTIONS (End) ===

  // === 10. CREATE & EDIT TASK FUNCTION (Start) ===
  const saveTask = async (data) => {
    clearMessages();
    const url = `/projects/${selectedProject.id}/tasks`;
    const ok = modal.task
      ? await runApi(() => api.put(`${url}/${modal.task.id}`, data), "Failed to update task")
      : await runApi(() => api.post(url, data), "Failed to create task");
    if (!ok) return;
    if (!modal.task) {
      setTaskTitle("");
      setTaskFilters(NO_FILTERS); // make sure the new task is visible
    }
    closeModal();
    reloadTasks();
  };

  // Add Task row: creates a task from the title alone, with default values.
  const quickAddTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    clearMessages();
    const ok = await runApi(
      () => api.post(`/projects/${selectedProject.id}/tasks`, { title: taskTitle.trim() }),
      "Failed to create task"
    );
    if (!ok) return;
    setTaskTitle("");
    setTaskFilters(NO_FILTERS);
    reloadTasks();
  };
  // === CREATE & EDIT TASK FUNCTION (End) ===

  // === 11. UPDATE TASK STATUS FUNCTION (Start) ===
  const updateTaskStatus = async (taskId, status) => {
    clearMessages();
    const ok = await runApi(
      () => api.put(`/projects/${selectedProject.id}/tasks/${taskId}`, { status }),
      "Failed to update task"
    );
    if (!ok) return;
    reloadTasks();
  };
  // === UPDATE TASK STATUS FUNCTION (End) ===

  // === 12. DELETE TASK FUNCTION (Start) ===
  const deleteTask = async (taskId) => {
    clearMessages();
    const ok = await runApi(
      () => api.delete(`/projects/${selectedProject.id}/tasks/${taskId}`),
      "Failed to delete task"
    );
    if (!ok) return;
    reloadTasks();
  };
  // === DELETE TASK FUNCTION (End) ===

  // === SEARCH & FILTER (Start) ===
  const visibleProjects = projects.filter((p) => matches(p.name, projectSearch));

  const setFilter = (key) => (value) => setTaskFilters((prev) => ({ ...prev, [key]: value }));
  // Falls back to "All" if the chosen member has been removed from the project.
  const assigneeFilter = members.some((m) => String(m.id) === taskFilters.assignee) ? taskFilters.assignee : "";
  const boardFilters = { ...taskFilters, assignee: assigneeFilter };
  const filtersActive = Boolean(taskFilters.search.trim() || taskFilters.priority || assigneeFilter);
  const selectedId = selectedProject?.id;

  // Reload the board when the project or a filter changes. Typing is debounced.
  useEffect(() => {
    if (!selectedId) return;
    const timer = setTimeout(
      () => loadTasks(selectedId, { search: taskFilters.search, priority: taskFilters.priority, assignee: assigneeFilter }),
      250
    );
    return () => clearTimeout(timer);
  }, [selectedId, taskFilters.search, taskFilters.priority, assigneeFilter, loadTasks]);
  // === SEARCH & FILTER (End) ===

  // === 13. UI / JSX RENDER (Start) ===
  return (
    <div className="app dashboard">
      {/* --- Header & Logout --- */}
      <header className="topbar">
        <h1>Project Management Dashboard</h1>
        <div className="topbar-user">
          {user && <span>{user.name} <span className="muted">ID: {user.id}</span></span>}
          <button type="button" className="btn" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      {/* --- Messages --- */}
      {error && !modal && <div className="banner banner-error" role="alert">{error}</div>}
      {msg && <div className="banner banner-success" role="status">{msg}</div>}

      <div className="layout">
        {/* --- Projects List & Create Form (Start) --- */}
        <aside className="sidebar">
          <button
            type="button"
            className={`overview-link${selectedProject ? "" : " active"}`}
            onClick={showOverview}
          >
            Overview
          </button>
          <h2>Projects</h2>
          <form className="inline-form" onSubmit={createProject}>
            <input
              placeholder="New project name"
              aria-label="New project name"
              maxLength={150}
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">Add</button>
          </form>
          <SearchBar
            value={projectSearch}
            onChange={setProjectSearch}
            placeholder="Search projects"
            inputRef={projectSearchInput}
          />
          <ul className="project-list">
            {visibleProjects.map((p) => (
              <li key={p.id} className={selectedProject?.id === p.id ? "active" : ""}>
                <button type="button" className="project-name" onClick={() => selectProject(p)}>{p.name}</button>
                {can(p, "project:update") && (
                  <button
                    type="button"
                    className="btn-icon project-action project-edit"
                    title="Edit project"
                    aria-label={`Edit project ${p.name}`}
                    onClick={() => openModal({ type: "project", project: p })}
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
                    onClick={() => deleteProject(p.id)}
                  >
                    <TrashIcon />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {projects.length > 0 && visibleProjects.length === 0 && <p className="empty">No matching projects</p>}
        </aside>
        {/* --- Projects List & Create Form (End) --- */}

        {/* --- Selected Project: Members & Kanban Board (Start) --- */}
        <main className="content">
          {!selectedProject && user && (
            <Overview
              user={user}
              version={overviewVersion}
              projects={projectsLoaded ? projects : null}
              onError={setError}
              onOpenProject={openProject}
              onFocusProjects={focusProjects}
            />
          )}
          {selectedProject && (
            <>
              <div className="project-header">
                <div className="project-info">
                  <h2>{selectedProject.name} — Tasks</h2>
                  {selectedProject.description && <p className="muted">{selectedProject.description}</p>}
                </div>
              </div>

              <MembersPanel
                key={selectedProject.id}
                members={members}
                ownerId={selectedProject.owner_id}
                canAdd={can(selectedProject, "project:add_member")}
                canRemove={can(selectedProject, "project:remove_member")}
                onAdd={addMember}
                onRemove={removeMember}
              />

              {/* Add Task Row */}
              {can(selectedProject, "task:create") && (
              <form className="inline-form add-task" onSubmit={quickAddTask}>
                <input
                  placeholder="New task title"
                  aria-label="New task title"
                  maxLength={200}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
                <button type="button" className="btn" onClick={() => openModal({ type: "task" })}>More options</button>
                <button type="submit" className="btn btn-primary">Add Task</button>
              </form>
              )}

              {/* Task Search & Filters */}
              <SearchBar
                value={taskFilters.search}
                onChange={setFilter("search")}
                placeholder="Search title or description"
                label="Search tasks"
                filters={[
                  {
                    label: "Priority",
                    value: taskFilters.priority,
                    onChange: setFilter("priority"),
                    options: PRIORITY_OPTIONS,
                  },
                  {
                    label: "Assignee",
                    value: assigneeFilter,
                    onChange: setFilter("assignee"),
                    options: [
                      { value: "", label: "All" },
                      ...members.map((m) => ({ value: String(m.id), label: m.name })),
                    ],
                  },
                ]}
              />

              {filtersActive && (
                <p className="muted board-summary">
                  {taskPaging.total} matching {taskPaging.total === 1 ? "task" : "tasks"}
                </p>
              )}

              {/* 3-Column Kanban Board */}
              <div className="board">
                {COLUMNS.map((col) => {
                  const columnTasks = tasks.filter((t) => t.status === col);
                  return (
                    <section key={col} className={`column column-${col.toLowerCase().replace(" ", "-")}`} aria-label={col}>
                      <h3>{col} <span className="count">{columnTasks.length}</span></h3>
                      {columnTasks.map((t) => (
                        <TaskCard
                          key={t.id}
                          task={t}
                          columns={COLUMNS}
                          assignee={members.find((m) => m.id === t.assignee_id)}
                          canUpdate={can(t, "task:update")}
                          canDelete={can(t, "task:delete")}
                          canComplete={can(t, "task:complete")}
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
              {taskPaging.loaded < taskPaging.pages && (
                <div className="load-more">
                  <span className="muted">Showing {tasks.length} of {taskPaging.total} tasks</span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => loadTasks(selectedProject.id, boardFilters, taskPaging.loaded + 1)}
                  >
                    Load more
                  </button>
                </div>
              )}
            </>
          )}
        </main>
        {/* --- Selected Project: Members & Kanban Board (End) --- */}
      </div>

      {/* --- Dialogs --- */}
      {modal?.type === "project" && (
        <Modal title="Edit project" error={error} onClose={closeModal}>
          <ProjectForm project={modal.project} onSubmit={updateProject} onCancel={closeModal} />
        </Modal>
      )}
      {modal?.type === "task" && (
        <Modal title={modal.task ? "Edit task" : "New task"} error={error} onClose={closeModal}>
          <TaskForm task={modal.task} initialTitle={taskTitle} members={members} onSubmit={saveTask} onCancel={closeModal} />
        </Modal>
      )}
    </div>
  );
  // === UI / JSX RENDER (End) ===
}
