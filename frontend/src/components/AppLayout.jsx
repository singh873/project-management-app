import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import api from "../api";
import formatError from "../utils/formatError";
import ProjectSidebar from "./ProjectSidebar";
import { Button, PageLoading } from "./Spinner";
import "../style/App.css";
import "../style/Dashboard.css";

// Shell for every signed-in page: header, the projects sidebar on the left, and the page on the right.
// Loads the current user (sends to /login without a valid session) and the project list, and passes
// { user, projects, reloadProjects } to pages through the outlet, so every view shares one list.
export default function AppLayout() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [projects, setProjects] = useState(null); // the first 100; null while loading
  const [projectsTotal, setProjectsTotal] = useState(0);
  const [projectsError, setProjectsError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const reloadProjects = useCallback(async () => {
    try {
      const page = (await api.get("/projects", { params: { limit: 100 } })).data;
      setProjects(page.items);
      setProjectsTotal(page.total);
      setProjectsError("");
    } catch (err) {
      setProjectsError(formatError(err, "Failed to load projects"));
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/login", { replace: true });
      return;
    }
    api.get("/auth/me")
      .then((res) => {
        setUser(res.data);
        reloadProjects();
      })
      .catch((err) => {
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          localStorage.removeItem("token");
          navigate("/login", { replace: true });
        } else {
          setError(formatError(err, "Failed to load your account"));
        }
      });
  }, [navigate, reloadProjects]);

  const logout = async () => {
    setLoggingOut(true);
    await api.post("/auth/logout").catch(() => {}); // signed out locally even if this fails
    localStorage.removeItem("token");
    navigate("/login");
  };

  return (
    <div className="app dashboard">
      <header className="topbar">
        <Link to="/" className="brand"><h1>Project Management Dashboard</h1></Link>
        <div className="topbar-user">
          {user && <span>{user.name} <span className="muted">ID: {user.id}</span></span>}
          <Button loading={loggingOut} onClick={logout}>Logout</Button>
        </div>
      </header>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {user && (
        <div className="layout">
          <ProjectSidebar projects={projects} total={projectsTotal} error={projectsError} reload={reloadProjects} />
          <main className="page">
            <Outlet context={{ user, projects, reloadProjects }} />
          </main>
        </div>
      )}
      {!user && !error && <PageLoading text="Loading your account..." />}
    </div>
  );
}
