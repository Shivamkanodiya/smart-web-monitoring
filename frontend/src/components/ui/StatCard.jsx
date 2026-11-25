import { Link } from 'react-router-dom';
import { Skeleton, SkeletonStat } from './Skeleton';

/**
 * StatCard  –  Icon chip + label + big number.
 * Optionally wraps in a <Link> for navigation.
 */
export function StatCard({ icon, label, value, iconBg, iconColor, to, loading }) {
  const inner = (
    <div className="card card-pad stat-card">
      <div className="stat-card-icon" style={{ background: iconBg }}>
        <span style={{ color: iconColor, display: 'flex' }}>{icon}</span>
      </div>
      <div>
        <div className="stat-card-label">{label}</div>
        {loading
          ? <SkeletonStat />
          : <div className="stat-card-value">{value ?? '—'}</div>
        }
      </div>
    </div>
  );

  if (to) {
    return <Link to={to} className="stat-card-link" style={{ textDecoration: 'none' }}>{inner}</Link>;
  }
  return inner;
}
