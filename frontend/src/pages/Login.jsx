import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import api from "../api";
import "../style/App.css";
import "../style/Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    setSaving(true);
    api.post("/auth/login", { email, password })
      .then((res) => {
        localStorage.setItem("token", res.data.access_token);
        navigate("/");
      })
      .catch((err) => {
        setError(err.response?.data?.detail || "Login failed");
        setSaving(false);
      });
  };

  return (
    <div className="app login-page">
      <h1>Welcome to the Project Management App</h1>
      <div className="login-card">
        <h1>Welcome back</h1>

        {params.get("expired") && !error && <p className="banner banner-info">Your session has expired. Please log in again.</p>}
        {error && <p className="banner banner-error">{error}</p>}

        <form className="form" onSubmit={handleSubmit}>
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Logging in..." : "Login"}</button>
        </form>

        <p className="login-switch">Don't have an account? <Link to="/register">Register</Link></p>
        
      </div>
    </div>
  );
}
