import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { AnalysePage } from './pages/AnalysePage';
import { CommunityPage } from './pages/CommunityPage';
import { ModerationPage } from './pages/ModerationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReportPage } from './pages/ReportPage';
import { SharedPage } from './pages/SharedPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<AnalysePage />} />
        <Route path="reports/:id" element={<ReportPage />} />
        <Route path="shared" element={<SharedPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="moderation" element={<ModerationPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
