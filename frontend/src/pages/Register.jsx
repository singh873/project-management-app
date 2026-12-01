import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import formatError from "../utils/formatError";
import "../style/App.css";
import "../style/Register.css";

// Must match UserRole in backend/app/schemas/auth.py
const ROLES = ["member", "manager", "developer", "designer", "tester"];

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      await api.post("/auth/register", { name, email, password, role: role || null });
      navigate("/login");
    } catch (err) {
      setError(formatError(err, "Registration failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app register-page">
      <main className="register-card">
        <h1>Create your account</h1>
        <p className="register-intro">
          Join your team to plan projects, assign tasks and follow progress from Todo to Completed.
        </p>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <form className="form" onSubmit={handleSubmit}>
          <label>
            Name
            <input type="text" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Password
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <label>
            Role (optional)
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">Not specified</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>Register</button>
        </form>
        <p className="register-switch">Already registered? <Link to="/login">Login</Link></p>
      </main>
    </div>
  );
}
