import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [projName, setProjName] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const navigate = useNavigate();

  const fetchProjects = async () => {
    const res = await api.get("/projects");
    setProjects(res.data);
  };

  const fetchTasks = async (projectId) => {
    const res = await api.get(`/projects/${projectId}/tasks`);
    setTasks(res.data);
  };

  useEffect(() => {
    api.get("/auth/me")
      .then((res) => {
        setUser(res.data);
        fetchProjects();
      })
      .catch(() => navigate("/login"));
  }, [navigate]);

  const handleLogout = async () => {
    await api.post("/auth/logout").catch(() => {});
    localStorage.removeItem("token");
    navigate("/login");
  };

  const createProject = async (e) => {
    e.preventDefault();
    if (!projName.trim()) return;
    await api.post("/projects", { name: projName });
    setProjName("");
    fetchProjects();
  };

  const deleteProject = async (id) => {
    await api.delete(`/projects/${id}`);
    if (selectedProject?.id === id) {
      setSelectedProject(null);
      setTasks([]);
    }
    fetchProjects();
  };

  const selectProject = (p) => {
    setSelectedProject(p);
    fetchTasks(p.id);
  };

  const createTask = async (e) => {
    e.preventDefault();
    if (!taskTitle.trim() || !selectedProject) return;
    await api.post(`/projects/${selectedProject.id}/tasks`, { title: taskTitle });
    setTaskTitle("");
    fetchTasks(selectedProject.id);
  };

  const updateTaskStatus = async (taskId, status) => {
    await api.put(`/projects/${selectedProject.id}/tasks/${taskId}`, { status });
    fetchTasks(selectedProject.id);
  };

  const deleteTask = async (taskId) => {
    await api.delete(`/projects/${selectedProject.id}/tasks/${taskId}`);
    fetchTasks(selectedProject.id);
  };

  return (
    <div style={{ maxWidth: 800, margin: "40px auto", fontFamily: "sans-serif", padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Dashboard {user ? `— ${user.name}` : ""}</h2>
        <button onClick={handleLogout}>Logout</button>
      </div>

      <hr />

      {/* Projects Section */}
      <h3>Projects</h3>
      <form onSubmit={createProject} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input
          placeholder="New project name..."
          value={projName}
          onChange={(e) => setProjName(e.target.value)}
          style={{ flex: 1, padding: 6 }}
        />
        <button type="submit">Add Project</button>
      </form>

      <ul style={{ listStyle: "none", padding: 0 }}>
        {projects.map((p) => (
          <li
            key={p.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "8px 12px",
              marginBottom: 6,
              border: "1px solid #444",
              background: selectedProject?.id === p.id ? "#2a2a2a" : "transparent",
              cursor: "pointer",
            }}
            onClick={() => selectProject(p)}
          >
            <span><strong>{p.name}</strong></span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                deleteProject(p.id);
              }}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>

      {/* Tasks Section */}
      {selectedProject && (
        <>
          <hr />
          <h3>Tasks for: {selectedProject.name}</h3>
          <form onSubmit={createTask} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <input
              placeholder="New task title..."
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              style={{ flex: 1, padding: 6 }}
            />
            <button type="submit">Add Task</button>
          </form>

          <ul style={{ listStyle: "none", padding: 0 }}>
            {tasks.map((t) => (
              <li
                key={t.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  marginBottom: 6,
                  border: "1px solid #444",
                }}
              >
                <span>{t.title}</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <select value={t.status} onChange={(e) => updateTaskStatus(t.id, e.target.value)}>
                    <option value="Todo">Todo</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <button onClick={() => deleteTask(t.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}