import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import AppLayout from "./components/AppLayout";
import ToastProvider from "./components/ToastProvider";
import Login from "./pages/Login";
import Register from "./pages/Register";
import OverviewPage from "./pages/OverviewPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import TaskDetailPage from "./pages/TaskDetailPage";

// Remounts the page when :id changes, so its state never mixes two projects or tasks
function ById({ page: Page }) {
  const { id } = useParams();
  return <Page key={id} id={id} />;
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<AppLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ById page={ProjectDetailPage} />} />
            <Route path="/tasks/:id" element={<ById page={TaskDetailPage} />} />
          </Route>
          <Route path="/dashboard" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
