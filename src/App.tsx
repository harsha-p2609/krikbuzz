import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { storage } from './lib/storage';
import { Layout } from './components/Layout';
import { MatchesPage } from './pages/MatchesPage';
import { MatchCentrePage } from './pages/MatchCentrePage';
import { RealMatchDetailPage } from './pages/RealMatchDetailPage';
import { AuthPage } from './pages/AuthPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { NotFoundPage } from './pages/NotFoundPage';

function RootEntry() {
  const { user } = useAuth();
  if (user || storage.isGuestSession()) {
    return <Navigate to="/matches" replace />;
  }
  return <Navigate to="/login" replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<RootEntry />} />
            <Route path="/matches" element={<MatchesPage />} />
            <Route path="/matches/:id" element={<MatchCentrePage />} />
            <Route path="/real-matches/:id" element={<RealMatchDetailPage />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
