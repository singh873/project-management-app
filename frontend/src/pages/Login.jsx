import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import formatError from "../utils/formatError";
import "../style/App.css";
import "../style/Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const res = await api.post("/auth/login", { email, password });
      localStorage.setItem("token", res.data.access_token);
      navigate("/dashboard");
    } catch (err) {
      setError(formatError(err, "Login failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app login-page">
      <main className="login-card">
        <h1>Welcome back</h1>
        <p className="login-intro">
          Log in to manage your projects, track tasks on the board and stay in sync with your team.
        </p>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <form className="form" onSubmit={handleSubmit}>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>Login</button>
        </form>
        <p className="login-switch">Don&apos;t have an account? <Link to="/register">Register</Link></p>
      </main>
    </div>
  );
}
