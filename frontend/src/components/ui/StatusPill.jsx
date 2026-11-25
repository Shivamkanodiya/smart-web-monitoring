import { getStatusClass, getStatusLabel } from '../../utils/statusColors';

/**
 * StatusPill  –  Coloured dot + label pill.
 * DOWN dot has a CSS pulse animation (respects prefers-reduced-motion).
 */
export function StatusPill({ status }) {
  const cls = getStatusClass(status);
  return (
    <span className={`status-pill ${cls}`}>
      <span className="status-dot" />
      {getStatusLabel(status)}
    </span>
  );
}
