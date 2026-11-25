import { NavLink, useNavigate } from 'react-router-dom';
import {
  Globe, LayoutDashboard, AlertTriangle,
  Activity, Bell, Settings, LogOut,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const NAV_ITEMS = [
  { to: '/overview',      label: 'Overview',            icon: LayoutDashboard },
  { to: '/websites',      label: 'Monitored Websites',  icon: Globe },
  { to: '/incidents',     label: 'Incidents',           icon: AlertTriangle },
  { to: '/performance',   label: 'Performance',         icon: Activity },
  { to: '/notifications', label: 'Notifications',       icon: Bell },
  { to: '/settings',      label: 'Settings',            icon: Settings },
];

function getInitials(name = '') {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
}

export function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={`sidebar-overlay${open ? ' open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Main navigation">
        {/* Logo */}
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon" aria-hidden="true">
            <Globe size={18} strokeWidth={2.5} />
          </div>
          <span className="sidebar-logo-text">WebMonitor</span>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `sidebar-nav-item${isActive ? ' active' : ''}`
              }
              onClick={onClose}
            >
              <Icon size={18} strokeWidth={2} aria-hidden="true" />
              <span className="sidebar-nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* User card */}
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar" aria-hidden="true">
              {getInitials(user?.name)}
            </div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user?.name || 'User'}</div>
              <div className="sidebar-user-email">{user?.email || ''}</div>
            </div>
            <button
              className="sidebar-logout-btn"
              onClick={handleLogout}
              title="Log out"
              aria-label="Log out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
