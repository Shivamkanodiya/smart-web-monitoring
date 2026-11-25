import { Menu } from 'lucide-react';

/**
 * Header  –  Sticky page header with title, subtitle, optional range selector
 *            and optional action slot.
 */
export function Header({ title, subtitle, rangeValue, onRangeChange, actions, onMenuClick }) {
  const RANGES = ['24h', '7d', '30d'];

  return (
    <header className="page-header">
      <button
        className="btn btn-ghost btn-icon header-menu-btn"
        onClick={onMenuClick}
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>

      <div className="page-header-titles">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>

      <div className="header-actions">
        {rangeValue && onRangeChange && (
          <div className="range-selector" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button
                key={r}
                className={`range-btn${rangeValue === r ? ' active' : ''}`}
                onClick={() => onRangeChange(r)}
                aria-pressed={rangeValue === r}
              >
                {r}
              </button>
            ))}
          </div>
        )}
        {actions}
      </div>
    </header>
  );
}
