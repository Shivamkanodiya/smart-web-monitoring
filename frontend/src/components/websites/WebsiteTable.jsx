import { Link } from 'react-router-dom';
import { Eye, Pencil, Trash2, PauseCircle, PlayCircle } from 'lucide-react';
import { StatusPill }  from '../ui/StatusPill';
import { Skeleton, SkeletonRow } from '../ui/Skeleton';
import { EmptyState }  from '../ui/EmptyState';
import { SslPill }     from '../ui/SslPill';
import { Globe }       from 'lucide-react';
import { formatMs, formatRelativeTime } from '../../utils/formatters';

/** Small type badge pill */
function TypeBadge({ type }) {
  if (!type || type === 'http') return null;
  const MAP = {
    api:       { label: 'API',       color: 'var(--blue)',   bg: 'var(--blue-tint)'   },
    tcp:       { label: 'TCP',       color: 'var(--purple)', bg: 'var(--purple-tint)' },
    heartbeat: { label: 'Heartbeat', color: 'var(--amber)',  bg: 'var(--amber-tint)'  },
  };
  const s = MAP[type] || { label: type, color: 'var(--text-muted)', bg: 'var(--border)' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', marginLeft: 6,
      padding: '1px 7px', borderRadius: 'var(--radius-pill)',
      fontSize: 10, fontWeight: 700, letterSpacing: '.04em',
      background: s.bg, color: s.color, verticalAlign: 'middle',
    }}>
      {s.label}
    </span>
  );
}

/**
 * WebsiteTable — Full monitor list with actions.
 * Phase 7: adds type badge, TCP host display, heartbeat pill,
 *           SSL pill, hides HTTP cols for tcp/heartbeat.
 */
export function WebsiteTable({ websites, loading, onEdit, onDelete, onTogglePause }) {
  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '0 var(--space-4)' }}>
        {[...Array(5)].map((_, i) => <SkeletonRow key={i} />)}
      </div>
    );
  }

  if (!websites?.length) {
    return (
      <EmptyState
        icon={Globe}
        title="No monitors yet"
        description="Add your first monitor to start tracking uptime and performance."
      />
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Target</th>
            <th>Status</th>
            <th>HTTP</th>
            <th>Response</th>
            <th>Last Checked</th>
            <th style={{ width: 130 }}></th>
          </tr>
        </thead>
        <tbody>
          {websites.map((w) => {
            const isPaused     = !!w.is_paused;
            const isHeartbeat  = w.type === 'heartbeat';
            const isTcp        = w.type === 'tcp';
            const displayStatus = isPaused ? 'PAUSED' : w.status;
            // For TCP show host:port; for heartbeat show "(heartbeat)"; else show url
            const targetLabel = isTcp
              ? `${w.url || ''}:${w.port || ''}`
              : isHeartbeat
                ? '(heartbeat)'
                : w.url;

            return (
              <tr key={w.id}>
                <td>
                  <Link
                    to={`/websites/${w.id}`}
                    style={{ fontWeight: 600, color: 'var(--text-primary)', textDecoration: 'none' }}
                  >
                    {w.name}
                  </Link>
                  <TypeBadge type={w.type} />
                </td>
                <td>
                  <span
                    className="cell-url"
                    title={targetLabel}
                    style={isTcp || isHeartbeat ? { fontStyle: 'italic', color: 'var(--text-muted)' } : undefined}
                  >
                    {targetLabel}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <StatusPill status={displayStatus} />
                    {w.ssl?.days_left != null && (
                      <SslPill days_left={w.ssl.days_left} valid_to={w.ssl.valid_to} />
                    )}
                  </div>
                </td>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                    {isPaused || isTcp || isHeartbeat ? '—' : (w.last_http_code ?? '—')}
                  </span>
                </td>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                    {isPaused ? '—' : formatMs(w.last_response_ms)}
                  </span>
                </td>
                <td style={{ color: 'var(--text-muted)' }}>
                  {formatRelativeTime(w.last_checked_at)}
                </td>
                <td>
                  <div className="row-actions">
                    <Link to={`/websites/${w.id}`} className="action-btn" title="View details">
                      <Eye size={15} />
                    </Link>
                    <button className="action-btn" onClick={() => onEdit(w)} title="Edit">
                      <Pencil size={15} />
                    </button>
                    {onTogglePause && (
                      <button
                        className="action-btn"
                        onClick={() => onTogglePause(w)}
                        title={isPaused ? 'Resume monitoring' : 'Pause monitoring'}
                        style={{ color: isPaused ? 'var(--green)' : 'var(--amber)' }}
                      >
                        {isPaused ? <PlayCircle size={15} /> : <PauseCircle size={15} />}
                      </button>
                    )}
                    <button className="action-btn danger" onClick={() => onDelete(w)} title="Delete">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
