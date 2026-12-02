import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api";
import FieldError from "../components/FieldError";
import { Button } from "../components/Spinner";
import { useToast } from "../components/toast-context";
import formatError from "../utils/formatError";
import { collectErrors, email as checkEmail, fieldProps, maxLength, password as checkPassword, required } from "../utils/validation";
import "../style/App.css";
import "../style/Register.css";

// Must match UserRole in backend/app/schemas/user.py
const ROLES = ["member", "manager", "developer", "designer", "tester"];

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const update = (setter, field) => (e) => {
    setter(e.target.value);
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const found = collectErrors({
      name: required(name, "Name") || maxLength(name, 100, "Name"),
      email: checkEmail(email),
      password: checkPassword(password),
    });
    setErrors(found);
    if (Object.keys(found).length) return;
    setError("");
    setSaving(true);
    try {
      await api.post("/auth/register", { name: name.trim(), email: email.trim(), password, role: role || null });
      toast("Account created. Please log in.");
      navigate("/login");
    } catch (err) {
      setError(formatError(err, "Registration failed"));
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
        <form className="form" onSubmit={handleSubmit} noValidate>
          <label>
            Name
            <input {...fieldProps("register-name", errors.name)} type="text" autoComplete="name" value={name} onChange={update(setName, "name")} />
            <FieldError id="register-name" message={errors.name} />
          </label>
          <label>
            Email
            <input {...fieldProps("register-email", errors.email)} type="email" autoComplete="email" value={email} onChange={update(setEmail, "email")} />
            <FieldError id="register-email" message={errors.email} />
          </label>
          <label>
            Password <span className="muted">(at least 8 characters)</span>
            <input {...fieldProps("register-password", errors.password)} type="password" autoComplete="new-password" value={password} onChange={update(setPassword, "password")} />
            <FieldError id="register-password" message={errors.password} />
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
          <Button type="submit" className="btn btn-primary" loading={saving}>Register</Button>
        </form>
        <p className="register-switch">Already registered? <Link to="/login">Login</Link></p>
      </main>
    </div>
  );
}
