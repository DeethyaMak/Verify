import { Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { AnalysisFlow } from "@/components/new-analysis/analysis-flow";

function App() {
  return (
    <Routes>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Navigate to="/new-analysis" replace />} />
        <Route path="new-analysis" element={<AnalysisFlow />} />
        <Route path="projects" element={<PlaceholderPage title="Projects" />} />
        <Route path="history" element={<PlaceholderPage title="History" />} />
        <Route path="documentation" element={<PlaceholderPage title="Documentation" />} />
        <Route path="settings" element={<PlaceholderPage title="Settings" />} />
        <Route path="profile" element={<PlaceholderPage title="Profile" />} />
      </Route>
    </Routes>
  );
}

export default App;
