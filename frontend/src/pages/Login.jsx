import { useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import api from "../api";
import FieldError from "../components/FieldError";
import { Button } from "../components/Spinner";
import formatError from "../utils/formatError";
import { collectErrors, email as checkEmail, fieldProps } from "../utils/validation";
import "../style/App.css";
import "../style/Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const expired = useSearchParams()[0].get("expired") === "1";

  const update = (setter, field) => (e) => {
    setter(e.target.value);
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const found = collectErrors({ email: checkEmail(email), password: password ? "" : "Password is required" });
    setErrors(found);
    if (Object.keys(found).length) return;
    setError("");
    setSaving(true);
    try {
      const res = await api.post("/auth/login", { email: email.trim(), password });
      localStorage.setItem("token", res.data.access_token);
      navigate("/");
    } catch (err) {
      setError(formatError(err, "Login failed"));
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
        {expired && !error && <div className="banner banner-info" role="status">Your session has expired. Please log in again.</div>}
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <form className="form" onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input {...fieldProps("login-email", errors.email)} type="email" autoComplete="email" value={email} onChange={update(setEmail, "email")} />
            <FieldError id="login-email" message={errors.email} />
          </label>
          <label>
            Password
            <input {...fieldProps("login-password", errors.password)} type="password" autoComplete="current-password" value={password} onChange={update(setPassword, "password")} />
            <FieldError id="login-password" message={errors.password} />
          </label>
          <Button type="submit" className="btn btn-primary" loading={saving}>Login</Button>
        </form>
        <p className="login-switch">Don&apos;t have an account? <Link to="/register">Register</Link></p>
      </main>
    </div>
  );
}
