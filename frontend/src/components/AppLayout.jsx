import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import api from "../api";
import ProjectSidebar from "./ProjectSidebar";
import "../style/App.css";
import "../style/Dashboard.css";

// Shell for every signed-in page: header, projects sidebar and the page.
// Pages get { user, projects, reloadProjects } through the outlet, so every view shares one list.
export default function AppLayout() {
  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState(null); // the first 100; null while loading
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const reloadProjects = useCallback(() => {
    api.get("/projects", { params: { limit: 100 } })
      .then((res) => {
        setProjects(res.data.items);
        setTotal(res.data.total);
      })
      .catch((err) => setError(err.response?.data?.detail || "Failed to load projects"));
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
      .catch((err) => setError(err.response?.data?.detail || "Failed to load your account"));
  }, [navigate, reloadProjects]);

  const logout = () => {
    api.post("/auth/logout")
      .catch(() => {}) // signed out locally even if this fails
      .finally(() => {
        localStorage.removeItem("token");
        navigate("/login");
      });
  };

  return (
    <div className="app dashboard">
      <header className="topbar">
        <Link to="/" className="brand"><h1>Project Management Dashboard</h1></Link>
        <div className="topbar-user">
          {user && <span>{user.name} <span className="muted">ID: {user.id}</span></span>}
          <button type="button" className="btn" onClick={logout}>Logout</button>
        </div>
      </header>
      {error && <p className="banner banner-error">{error}</p>}
      {!user && !error && <p className="page-loading">Loading your account...</p>}
      {user && (
        <div className="layout">
          <ProjectSidebar projects={projects} total={total} reload={reloadProjects} />
          <main className="page"><Outlet context={{ user, projects, reloadProjects }} /></main>
        </div>
      )}
    </div>
  );
}
