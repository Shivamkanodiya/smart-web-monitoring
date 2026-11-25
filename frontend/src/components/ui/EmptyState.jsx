/**
 * EmptyState  –  Inline SVG icon + message + optional CTA button.
 */
export function EmptyState({ title, description, action, icon: Icon }) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        {Icon
          ? <Icon size={48} strokeWidth={1.5} />
          : (
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect x="6" y="10" width="36" height="28" rx="4" stroke="currentColor" strokeWidth="2" />
              <line x1="14" y1="20" x2="34" y2="20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <line x1="14" y1="27" x2="26" y2="27" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )
        }
      </div>
      <div className="empty-state-title">{title}</div>
      {description && <p className="empty-state-desc">{description}</p>}
      {action && action}
    </div>
  );
}
