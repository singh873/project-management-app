import axios from "axios";

// Set VITE_API_URL (in frontend/.env or the build environment) to point at another backend
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api" });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Login, register and logout handle their own 401s
const OWN_401 = ["/auth/login", "/auth/register", "/auth/logout"];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Pages show err.response?.data?.detail, so make it a plain string in every case
    if (!error.response) error.response = { data: { detail: "Could not reach the server" } };
    const detail = error.response.data?.detail;
    if (Array.isArray(detail)) error.response.data.detail = detail.map((d) => `${d.loc?.at(-1) ?? ""}: ${d.msg}`).join("; ");

    // An expired or rejected token ends the session and returns to the login page
    const url = error.config?.url ?? "";
    if (error.response.status === 401 && localStorage.getItem("token") && !OWN_401.some((path) => url.endsWith(path))) {
      localStorage.removeItem("token");
      window.location.assign("/login?expired=1");
    }
    return Promise.reject(error);
  }
);

export default api;
