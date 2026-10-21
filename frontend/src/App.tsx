import { Navigate, Route, Routes } from "react-router-dom";

import { LoginPage } from "@/components/auth/login-page";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/AppShell";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { AnalysisFlow } from "@/components/new-analysis/analysis-flow";

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<AppShell />}>
        <Route index element={<Navigate to="/new-analysis" replace />} />
        <Route path="new-analysis" element={<AnalysisFlow />} />
        <Route path="documentation" element={<PlaceholderPage title="Documentation" />} />
        <Route element={<RequireAuth />}>
          <Route path="projects" element={<PlaceholderPage title="Projects" />} />
          <Route path="history" element={<PlaceholderPage title="History" />} />
          <Route path="settings" element={<PlaceholderPage title="Settings" />} />
          <Route path="profile" element={<PlaceholderPage title="Profile" />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default App;
