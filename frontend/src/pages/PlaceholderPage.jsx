import { useOutletContext } from 'react-router-dom';
import { Header } from '../components/layout/Header';

const PHASE_ICONS = {
  AlertTriangle: '⚠️',
  Activity:      '📈',
  Bell:          '🔔',
  Settings:      '⚙️',
};

/**
 * PlaceholderPage  –  Reusable stub for pages not yet built.
 */
export default function PlaceholderPage({ title, icon = 'Activity' }) {
  const ctx = useOutletContext();
  const onMenuClick = ctx?.onMenuClick;

  return (
    <>
      <Header
        title={title}
        subtitle="Coming soon"
        onMenuClick={onMenuClick}
      />
      <div className="app-content">
        <div className="placeholder-page">
          <span className="placeholder-badge">
            {PHASE_ICONS[icon] || '📋'} Phase 5
          </span>
          <h2 className="placeholder-title">{title}</h2>
          <p className="placeholder-desc">
            This section is being built in Phase 5. Check back soon!
          </p>
        </div>
      </div>
    </>
  );
}
