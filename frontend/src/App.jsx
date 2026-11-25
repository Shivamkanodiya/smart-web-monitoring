import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider }     from './contexts/AuthContext';
import { ToastProvider }    from './components/ui/ToastContext';
import { ProtectedRoute }   from './components/layout/ProtectedRoute';
import { AppShell }         from './components/layout/AppShell';
import Login                from './pages/Login';
import Signup               from './pages/Signup';
import Overview             from './pages/Overview';
import Websites             from './pages/Websites';
import WebsiteDetail        from './pages/WebsiteDetail';
import PlaceholderPage      from './pages/PlaceholderPage';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/login"  element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/overview" replace />} />
                <Route path="/overview"      element={<Overview />} />
                <Route path="/websites"      element={<Websites />} />
                <Route path="/websites/:id"  element={<WebsiteDetail />} />
                <Route path="/incidents"     element={<PlaceholderPage title="Incidents"      icon="AlertTriangle" />} />
                <Route path="/performance"   element={<PlaceholderPage title="Performance"    icon="Activity" />} />
                <Route path="/notifications" element={<PlaceholderPage title="Notifications"  icon="Bell" />} />
                <Route path="/settings"      element={<PlaceholderPage title="Settings"       icon="Settings" />} />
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
