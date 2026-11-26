import { useState } from 'react';
import { Modal } from '../ui/Modal';

/**
 * MaintenanceWindowForm  –  Modal to add a maintenance window.
 * Validates that ends_at > starts_at client-side.
 */
export function MaintenanceWindowForm({ onSave, onClose, loading }) {
  // Default starts_at = now rounded to minute, ends_at = +1h
  function defaultStart() {
    const d = new Date();
    d.setSeconds(0, 0);
    return toLocalInput(d);
  }
  function defaultEnd() {
    const d = new Date(Date.now() + 3600_000);
    d.setSeconds(0, 0);
    return toLocalInput(d);
  }

  const [startsAt, setStartsAt] = useState(defaultStart);
  const [endsAt,   setEndsAt]   = useState(defaultEnd);
  const [error,    setError]     = useState('');

  function toLocalInput(date) {
    // datetime-local expects "YYYY-MM-DDTHH:mm"
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!startsAt || !endsAt) { setError('Both times are required'); return; }
    if (new Date(endsAt) <= new Date(startsAt)) {
      setError('End time must be after start time');
      return;
    }
    setError('');
    onSave({
      starts_at: new Date(startsAt).toISOString(),
      ends_at:   new Date(endsAt).toISOString(),
    });
  }

  return (
    <Modal
      title="Add Maintenance Window"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="mw-form" disabled={loading}>
            {loading ? 'Saving…' : 'Add Window'}
          </button>
        </>
      }
    >
      {error && (
        <div style={{
          background: 'var(--red-tint)', border: '1px solid rgba(220,38,38,.2)',
          borderRadius: 'var(--radius-sm)', padding: 'var(--space-3) var(--space-4)',
          color: 'var(--red)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-5)',
        }}>
          {error}
        </div>
      )}
      <form id="mw-form" onSubmit={handleSubmit} noValidate>
        <div className="form-group">
          <label className="form-label" htmlFor="mw-start">Start time</label>
          <input
            id="mw-start"
            type="datetime-local"
            className="form-input"
            value={startsAt}
            onChange={(e) => { setStartsAt(e.target.value); setError(''); }}
            required
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="mw-end">End time</label>
          <input
            id="mw-end"
            type="datetime-local"
            className="form-input"
            value={endsAt}
            onChange={(e) => { setEndsAt(e.target.value); setError(''); }}
            required
          />
          <span className="form-hint">
            During a maintenance window, checks are stored as "MAINTENANCE" but no alerts are sent and uptime is unaffected.
          </span>
        </div>
      </form>
    </Modal>
  );
}
