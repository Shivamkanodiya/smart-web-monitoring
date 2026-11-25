import { AlertCircle, RefreshCw } from 'lucide-react';

/**
 * ErrorState  –  Red-tinted card with retry button.
 */
export function ErrorState({ message, onRetry }) {
  return (
    <div className="error-state">
      <AlertCircle size={20} style={{ color: 'var(--red)', flexShrink: 0 }} />
      <span className="error-state-msg">{message || 'Something went wrong'}</span>
      {onRetry && (
        <button className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} />
          Retry
        </button>
      )}
    </div>
  );
}
