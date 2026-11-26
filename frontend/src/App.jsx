import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthProvider }     from './contexts/AuthContext';
import { ToastProvider }    from './components/ui/ToastContext';
import { ProtectedRoute }   from './components/layout/ProtectedRoute';
import { AppShell }         from './components/layout/AppShell';
import Login                from './pages/Login';
import Signup               from './pages/Signup';
import Overview             from './pages/Overview';
import Websites             from './pages/Websites';
import WebsiteDetail        from './pages/WebsiteDetail';
import Incidents            from './pages/Incidents';
import Performance          from './pages/Performance';
import NotificationsPage    from './pages/NotificationsPage';
import Settings             from './pages/Settings';
import PublicStatusPage     from './pages/PublicStatusPage';

/** Apply saved theme on first paint — before React hydration flash */
function ThemeBootstrap() {
  useEffect(() => {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') {
        document.documentElement.setAttribute('data-theme', saved);
        return;
      }
    } catch { /* ignore */ }
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }, []);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <ThemeBootstrap />
          <Routes>
            {/* Fully public — no auth, no shell */}
            <Route path="/status/:slug" element={<PublicStatusPage />} />

            {/* Auth pages */}
            <Route path="/login"  element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/overview" replace />} />
                <Route path="/overview"      element={<Overview />} />
                <Route path="/websites"      element={<Websites />} />
                <Route path="/websites/:id"  element={<WebsiteDetail />} />
                <Route path="/incidents"     element={<Incidents />} />
                <Route path="/performance"   element={<Performance />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings"      element={<Settings />} />
              </Route>
            </Route>

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
