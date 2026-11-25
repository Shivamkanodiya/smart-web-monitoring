import { Link } from 'react-router-dom';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { StatusPill }  from '../ui/StatusPill';
import { Skeleton, SkeletonRow } from '../ui/Skeleton';
import { EmptyState }  from '../ui/EmptyState';
import { Globe }       from 'lucide-react';
import { formatMs, formatRelativeTime } from '../../utils/formatters';

/**
 * WebsiteTable  –  Full website list with actions.
 */
export function WebsiteTable({ websites, loading, onEdit, onDelete }) {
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
            <th style={{ width: 100 }}></th>
          </tr>
        </thead>
        <tbody>
          {websites.map((w) => (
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
              <td><StatusPill status={w.status} /></td>
              <td>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                  {w.last_http_code ?? '—'}
                </span>
              </td>
              <td>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                  {formatMs(w.last_response_ms)}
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
                  <button className="action-btn danger" onClick={() => onDelete(w)} title="Delete">
                    <Trash2 size={15} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
