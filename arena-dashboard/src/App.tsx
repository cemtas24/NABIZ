import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './context/SessionContext';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import DraftsPage from './pages/DraftsPage';
import SporControl from './pages/SporControl';
import EconomyManagement from './pages/EconomyManagement';
import QuestionsPage from './pages/QuestionsPage';
import PublishedNewsPage from './pages/PublishedNewsPage';
import UnifiedEditorPage from './pages/unified_editor';

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-[100dvh] min-h-screen bg-black text-[#e8e8e8]">{children}</div>;
}

function Protected({ children }: { children: React.ReactNode }) {
  const { session, loading } = useSession();
  if (loading) {
    return <div className="min-h-screen bg-black" />;
  }
  if (session) {
    return <>{children}</>;
  }
  if (!session) {
    return (
      <Shell>
        <Navigate to="/login" replace />
      </Shell>
    );
  }
  return <>{children}</>;
}

export default function App() {
  const { session, loading } = useSession();
  const hasSession = Boolean(session);

  return (
    <Shell>
      <Routes>
        <Route
          path="/login"
          element={
            loading ? (
              <div className="min-h-screen bg-black" />
            ) : hasSession ? (
              <Navigate to="/taslaklar" replace />
            ) : (
              <LoginPage sessionBusy={loading} />
            )
          }
        />
        <Route
          path="/"
          element={
            <Protected>
              <Dashboard />
            </Protected>
          }
        >
          <Route index element={<Navigate to="taslaklar" replace />} />
          <Route path="taslaklar" element={<DraftsPage />} />
          <Route path="yayindaki-haberler" element={<PublishedNewsPage />} />
          <Route path="sorular" element={<QuestionsPage />} />
          <Route path="manuel-sosyal-medya" element={<UnifiedEditorPage />} />
          <Route path="spor" element={<SporControl />} />
          <Route path="ekonomi" element={<EconomyManagement />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
