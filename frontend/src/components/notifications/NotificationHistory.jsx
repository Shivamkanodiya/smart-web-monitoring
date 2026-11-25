import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CheckCircle, XCircle } from 'lucide-react';
import { Skeleton, SkeletonRow } from '../components/ui/Skeleton';
import { EmptyState }     from '../components/ui/EmptyState';
import { ErrorState }     from '../components/ui/ErrorState';
import { useFetch }       from '../hooks/useFetch';
import { notificationsApi } from '../services/notificationsApi';
import { formatLocalTime } from '../utils/formatters';

const TYPE_LABELS = { failure: 'Failure', recovery: 'Recovery', test: 'Test' };
const CHANNEL_LABELS = { email: '📧 Email', telegram: '✈️ Telegram', discord: '🎮 Discord' };

function DeliveryBadge({ status, error }) {
  if (status === 'sent') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4,
        color: 'var(--green)', fontSize: 'var(--text-xs)', fontWeight: 600 }}>
        <CheckCircle size={12} /> Sent
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        className="has-tooltip"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4,
          color: 'var(--red)', fontSize: 'var(--text-xs)', fontWeight: 600, cursor: 'help' }}
      >
        <XCircle size={12} /> Failed
        {error && <span className="tooltip-text">{error}</span>}
      </span>
    );
  }
  return <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>{status}</span>;
}

export default function NotificationHistory() {
  const [searchParams, setSearchParams] = useSearchParams();

  const type            = searchParams.get('type')            || '';
  const delivery_status = searchParams.get('delivery_status') || '';
  const page            = parseInt(searchParams.get('page') || '1', 10);

  function setParam(key, value) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value); else next.delete(key);
      next.set('page', '1');
      return next;
    });
  }

  function setPage(p) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('page', String(p));
      return next;
    });
  }

  const { data, loading, error, refetch } = useFetch(
    useCallback(() =>
      notificationsApi.list({
        ...(type            ? { type }            : {}),
        ...(delivery_status ? { delivery_status } : {}),
        page,
        limit: 20,
      }),
      [type, delivery_status, page]
    ),
    [type, delivery_status, page]
  );

  const notifications = data?.notifications || [];
  const pagination    = data?.pagination    || {};

  return (
    <>
      {/* Filters */}
      <div className="filter-bar">
        <select className="filter-select" value={type} onChange={(e) => setParam('type', e.target.value)}>
          <option value="">All types</option>
          <option value="failure">Failure</option>
          <option value="recovery">Recovery</option>
          <option value="test">Test</option>
        </select>
        <select className="filter-select" value={delivery_status} onChange={(e) => setParam('delivery_status', e.target.value)}>
          <option value="">All statuses</option>
          <option value="sent">Sent</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={refetch} />}

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '0 var(--space-5)', display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 'var(--space-3)' }}>
            {[...Array(6)].map((_, i) => <SkeletonRow key={i} />)}
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="Notifications appear here once an incident opens or resolves."
          />
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Website</th>
                  <th>Type</th>
                  <th>Channel</th>
                  <th>Sent at</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td style={{ fontWeight: 600 }}>{n.website_name || '—'}</td>
                    <td>
                      <span style={{
                        fontSize: 'var(--text-xs)', fontWeight: 600,
                        color: n.type === 'failure' ? 'var(--red)' : n.type === 'recovery' ? 'var(--green)' : 'var(--text-muted)',
                      }}>
                        {TYPE_LABELS[n.type] || n.type}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                      {CHANNEL_LABELS[n.channel] || n.channel}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)' }}>
                      {formatLocalTime(n.sent_at)}
                    </td>
                    <td>
                      <DeliveryBadge status={n.delivery_status} error={n.error_message} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {pagination.totalPages > 1 && (
              <div className="pagination">
                <span className="pagination-info">
                  {pagination.total} notifications · page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="pagination-controls">
                  <button className="btn btn-secondary btn-sm" disabled={page <= 1}
                    onClick={() => setPage(page - 1)}>Prev</button>
                  <button className="btn btn-secondary btn-sm" disabled={page >= pagination.totalPages}
                    onClick={() => setPage(page + 1)}>Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
