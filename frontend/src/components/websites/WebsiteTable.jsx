import { Link } from 'react-router-dom';
import { Eye, Pencil, Trash2, PauseCircle, PlayCircle } from 'lucide-react';
import { StatusPill }  from '../ui/StatusPill';
import { Skeleton, SkeletonRow } from '../ui/Skeleton';
import { EmptyState }  from '../ui/EmptyState';
import { Globe }       from 'lucide-react';
import { formatMs, formatRelativeTime } from '../../utils/formatters';

/**
 * WebsiteTable  –  Full website list with actions.
 * Phase 6: adds pause/resume button, paused/maintenance pill support.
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
        title="No websites yet"
        description="Add your first website to start monitoring its uptime and performance."
      />
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>URL</th>
            <th>Status</th>
            <th>HTTP</th>
            <th>Response</th>
            <th>Last Checked</th>
            <th style={{ width: 120 }}></th>
          </tr>
        </thead>
        <tbody>
          {websites.map((w) => {
            const isPaused = !!w.is_paused;
            const displayStatus = isPaused ? 'PAUSED' : w.status;
            return (
              <tr key={w.id}>
                <td>
                  <Link
                    to={`/websites/${w.id}`}
                    style={{ fontWeight: 600, color: 'var(--text-primary)', textDecoration: 'none' }}
                  >
                    {w.name}
                  </Link>
                </td>
                <td>
                  <span className="cell-url" title={w.url}>{w.url}</span>
                </td>
                <td><StatusPill status={displayStatus} /></td>
                <td>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                    {isPaused ? '—' : (w.last_http_code ?? '—')}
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
