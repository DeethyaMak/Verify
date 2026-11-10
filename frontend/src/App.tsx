import { Navigate, Route, Routes } from "react-router-dom";

import { HistoryPage } from "@/components/history/history-page";
import { SavedAnalysisPage } from "@/components/history/saved-analysis-page";
import { ProjectDetailPage } from "@/components/projects/project-detail-page";
import { ProjectsPage } from "@/components/projects/projects-page";
import { LoginPage } from "@/components/auth/login-page";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/AppShell";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { AnalysisFlow } from "@/components/new-analysis/analysis-flow";
import { ProfilePage } from "@/components/profile/profile-page";
import { SettingsPage } from "@/components/settings/settings-page";

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<AppShell />}>
        {/* Guest/limited-access mode (FE-NAV-03): New Analysis and Documentation are open to
            everyone, signed in or not. Anonymous visitors get a capped number of free analyses,
            enforced server-side; the other pages below still need an account. */}
        <Route index element={<Navigate to="/new-analysis" replace />} />
        <Route path="new-analysis" element={<AnalysisFlow />} />
        <Route path="documentation" element={<PlaceholderPage title="Documentation" />} />
        <Route element={<RequireAuth />}>
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectDetailPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="history/:analysisId" element={<SavedAnalysisPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default App;
