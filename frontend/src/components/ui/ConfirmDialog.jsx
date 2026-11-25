import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

/**
 * ConfirmDialog  –  Danger-variant modal for destructive actions.
 */
export function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onClose, loading }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading ? 'Deleting…' : confirmLabel}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
        <div style={{
          background: 'var(--red-tint)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-3)',
          flexShrink: 0,
        }}>
          <AlertTriangle size={20} style={{ color: 'var(--red)' }} />
        </div>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          {message}
        </p>
      </div>
    </Modal>
  );
}
