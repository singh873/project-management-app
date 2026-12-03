import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import { useToast } from "../components/toast-context";
import "../style/App.css";
import "../style/Login.css";

// Must match UserRole in backend/app/schemas/user.py
const ROLES = ["member", "manager", "developer", "designer", "tester"];

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords do not match");
    setSaving(true);
    api.post("/auth/register", { name: name.trim(), email, password, role: role || null })
      .then(() => {
        toast("Account created. Please log in.");
        navigate("/login");
      })
      .catch((err) => {
        setError(err.response?.data?.detail || "Registration failed");
        setSaving(false);
      });
  };

  return (
    <div className="app login-page">
      <h1>Join the Project Management App</h1>
      <div className="login-card">
        <h1>Create your account</h1>

        {error && <p className="banner banner-error">{error}</p>}

        <form className="form" onSubmit={handleSubmit}>
          <input type="text" placeholder="Name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} required />
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password (at least 8 characters)" minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <input type="password" placeholder="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Role (optional)</option>
            {ROLES.map((r) => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
          </select>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Creating account..." : "Register"}</button>
        </form>

        <p className="login-switch">Already registered? <Link to="/login">Login</Link></p>
      </div>
    </div>
  );
}
