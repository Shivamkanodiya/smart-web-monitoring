import { useCallback, useState } from 'react';
import { useSearchParams, useOutletContext } from 'react-router-dom';
import { Download, CheckCircle } from 'lucide-react';
import { Header }         from '../components/layout/Header';
import { StatusPill }     from '../components/ui/StatusPill';
import { IncidentPanel }  from '../components/incidents/IncidentPanel';
import { Skeleton, SkeletonRow } from '../components/ui/Skeleton';
import { EmptyState }     from '../components/ui/EmptyState';
import { ErrorState }     from '../components/ui/ErrorState';
import { useFetch }       from '../hooks/useFetch';
import { usePoll }        from '../hooks/usePoll';
import { incidentsApi }   from '../services/incidentsApi';
import { websitesApi, downloadCsv } from '../services/websitesApi';
import { useToast }       from '../components/ui/ToastContext';
import { formatLocalTime, formatDuration } from '../utils/formatters';

const TABS = [
  { key: '',           label: 'All' },
  { key: 'OPEN',       label: 'Open' },
  { key: 'RESOLVED',   label: 'Resolved' },
];

function IncidentBadge({ status }) {
  const isOpen = status === 'OPEN';
  return (
    <span className={`badge ${isOpen ? 'open' : 'resolved'}`}>
      {isOpen ? 'OPEN' : 'RESOLVED'}
    </span>
  );
}

export default function Incidents() {
  const { onMenuClick } = useOutletContext();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [panelId, setPanelId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const status    = searchParams.get('status') || '';
  const websiteId = searchParams.get('website_id') || '';
  const page      = parseInt(searchParams.get('page') || '1', 10);

  function setParam(key, value) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set('page', '1'); // reset page on filter change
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

  // Websites for filter dropdown
  const { data: wsData } = useFetch(useCallback(() => websitesApi.list(), []), []);
  const websites = wsData || [];

  // Incidents
  const { data, loading, error, refetch } = useFetch(
    useCallback(() =>
      incidentsApi.list({
        ...(status     ? { status }             : {}),
        ...(websiteId  ? { website_id: websiteId } : {}),
        page,
        limit: 20,
      }),
      [status, websiteId, page]
    ),
    [status, websiteId, page]
  );
  usePoll(refetch);

  const incidents  = data?.incidents   || [];
  const pagination = data?.pagination  || {};

  async function handleExport() {
    setExporting(true);
    try {
      const params = {};
      if (status)    params.status     = status;
      if (websiteId) params.website_id = websiteId;
      await downloadCsv('/api/export/incidents.csv', params, 'incidents.csv');
    } catch {
      toast.error('Export failed');
    } finally { setExporting(false); }
  }

  return (
    <>
      <Header
        title="Incidents"
        subtitle="Outages and their resolution timeline"
        onMenuClick={onMenuClick}
        actions={
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleExport}
            disabled={exporting}
            style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
          >
            <Download size={14} /> {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        }
      />

      <div className="app-content">
        {/* Tabs */}
        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-btn${status === t.key ? ' active' : ''}`}
              onClick={() => setParam('status', t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Website filter */}
        {websites.length > 0 && (
          <div className="filter-bar">
            <select
              className="filter-select"
              value={websiteId}
              onChange={(e) => setParam('website_id', e.target.value)}
            >
              <option value="">All websites</option>
              {websites.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
        )}

        {error && <ErrorState message={error} onRetry={refetch} />}

        <div className="card" style={{ overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: '0 var(--space-5)', display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 'var(--space-3)' }}>
              {[...Array(6)].map((_, i) => <SkeletonRow key={i} />)}
            </div>
          ) : incidents.length === 0 ? (
            <EmptyState
              icon={CheckCircle}
              title="No incidents"
              description="Everything is running smoothly. No outages found for the selected filters."
            />
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Website</th>
                    <th>Failure type</th>
                    <th>HTTP</th>
                    <th>Started</th>
                    <th>Resolved</th>
                    <th>Duration</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((inc) => (
                    <tr
                      key={inc.id}
                      onClick={() => setPanelId(inc.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td style={{ fontWeight: 600 }}>{inc.website_name}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{inc.failure_type || '—'}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {inc.http_code || '—'}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)' }}>
                        {formatLocalTime(inc.started_at)}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', fontFamily: 'var(--font-mono)' }}>
                        {inc.resolved_at ? formatLocalTime(inc.resolved_at) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {formatDuration(inc.duration_ms)}
                      </td>
                      <td><IncidentBadge status={inc.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {pagination.totalPages > 1 && (
                <div className="pagination">
                  <span className="pagination-info">
                    {pagination.total} incidents · page {pagination.page} of {pagination.totalPages}
                  </span>
                  <div className="pagination-controls">
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={page <= 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Prev
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage(page + 1)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {panelId && (
        <IncidentPanel incidentId={panelId} onClose={() => setPanelId(null)} />
      )}
    </>
  );
}
