import { useEffect } from 'react';
import { X, AlertTriangle, CheckCircle } from 'lucide-react';
import { useFetch }  from '../../hooks/useFetch';
import { incidentsApi } from '../../services/incidentsApi';
import { StatusPill }   from '../ui/StatusPill';
import { Skeleton }     from '../ui/Skeleton';
import { formatLocalTime, formatDuration } from '../../utils/formatters';

function Badge({ status }) {
  const isOpen = status === 'OPEN';
  return (
    <span className={`badge ${isOpen ? 'open' : 'resolved'}`}>
      {isOpen ? <AlertTriangle size={11} /> : <CheckCircle size={11} />}
      {isOpen ? 'OPEN' : 'RESOLVED'}
    </span>
  );
}

/**
 * IncidentPanel  –  Slide-in panel from right showing incident detail + checks.
 */
export function IncidentPanel({ incidentId, onClose }) {
  const { data, loading } = useFetch(
    () => incidentsApi.getOne(incidentId),
    [incidentId]
  );

  // Close on Escape
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const inc = data?.incident;
  const checks = data?.checks || [];

  const duration = inc
    ? (inc.resolved_at
        ? new Date(inc.resolved_at) - new Date(inc.started_at)
        : Date.now()          - new Date(inc.started_at))
    : null;

  return (
    <>
      <div className="panel-backdrop" onClick={onClose} />
      <div className="panel" role="dialog" aria-label="Incident details">
        <div className="panel-header">
          <h2 className="panel-title">Incident Details</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="panel-body">
          {loading && (
            <>
              <Skeleton style={{ height: 24, width: '60%', marginBottom: 12 }} />
              <Skeleton style={{ height: 16, width: '40%', marginBottom: 24 }} />
              <Skeleton style={{ height: 100 }} />
            </>
          )}

          {!loading && inc && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-5)' }}>
                <Badge status={inc.status} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  #{inc.id}
                </span>
              </div>

              <div style={{ display: 'grid', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
                {[
                  { label: 'Website',      value: inc.website_name || inc.website_id },
                  { label: 'Failure type', value: inc.failure_type || '—' },
                  { label: 'HTTP code',    value: inc.http_code    || '—', mono: true },
                  { label: 'Started at',   value: formatLocalTime(inc.started_at) },
                  { label: 'Resolved at',  value: inc.resolved_at ? formatLocalTime(inc.resolved_at) : '—' },
                  { label: 'Duration',     value: formatDuration(duration), mono: true },
                ].map(({ label, value, mono }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{label}</span>
                    <span style={{
                      fontWeight: 600,
                      fontFamily: mono ? 'var(--font-mono)' : undefined,
                    }}>{value}</span>
                  </div>
                ))}
              </div>

              {checks.length > 0 && (
                <>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)',
                    letterSpacing: '.05em', textTransform: 'uppercase', marginBottom: 'var(--space-3)' }}>
                    Related Checks ({checks.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {checks.slice(0, 20).map((c) => (
                      <div key={c.id} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: 'var(--space-2) var(--space-3)',
                        background: 'var(--app-bg)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: 'var(--text-xs)',
                      }}>
                        <StatusPill status={c.status} />
                        <span style={{ color: 'var(--text-muted)' }}>{formatLocalTime(c.checked_at)}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                          {c.http_code || c.error_type || '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
