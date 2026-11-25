import { useState, useCallback } from 'react';
import { useParams, Link, useOutletContext } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Header }            from '../components/layout/Header';
import { ResponseTimeChart } from '../components/charts/ResponseTimeChart';
import { StatusPill }        from '../components/ui/StatusPill';
import { IncidentPanel }     from '../components/incidents/IncidentPanel';
import { Skeleton }          from '../components/ui/Skeleton';
import { ErrorState }        from '../components/ui/ErrorState';
import { useFetch }          from '../hooks/useFetch';
import { usePoll }           from '../hooks/usePoll';
import { websitesApi }       from '../services/websitesApi';
import { incidentsApi }      from '../services/incidentsApi';
import { dashboardApi }      from '../services/dashboardApi';
import {
  formatMs, formatRelativeTime, formatLocalTime, formatDuration,
} from '../utils/formatters';

function DetailStat({ label, children, loading }) {
  return (
    <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)',
        letterSpacing: '.05em', textTransform: 'uppercase' }}>{label}</div>
      {loading
        ? <Skeleton style={{ height: 32, width: 100 }} />
        : <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{children}</div>
      }
    </div>
  );
}

export default function WebsiteDetail() {
  const { id } = useParams();
  const { onMenuClick } = useOutletContext();
  const [range, setRange] = useState('24h');
  const [openIncidentId, setOpenIncidentId] = useState(null);
  const [page, setPage] = useState(1);
  const PER_PAGE = 20;

  const siteFetch = useFetch(
    useCallback(() => websitesApi.getOne(id), [id]),
    [id]
  );

  const resultsFetch = useFetch(
    useCallback(() => websitesApi.getResults(id, range), [id, range]),
    [id, range]
  );
  usePoll(resultsFetch.refetch);

  const incidentsFetch = useFetch(
    useCallback(() => incidentsApi.list({ website_id: id, limit: 5 }), [id]),
    [id]
  );

  const chartFetch = useFetch(
    useCallback(() => dashboardApi.getResponseTime(range), [range]),
    [range]
  );

  const site    = siteFetch.data;
  const results = resultsFetch.data || [];
  const incidents = incidentsFetch.data?.incidents || [];

  // paginate results
  const pageResults = results.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const totalPages  = Math.ceil(results.length / PER_PAGE);

  return (
    <>
      <Header
        title={site?.name || 'Website Details'}
        subtitle={site?.url}
        rangeValue={range}
        onRangeChange={setRange}
        onMenuClick={onMenuClick}
      />

      <div className="app-content">
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <Link to="/websites">Websites</Link>
          <ChevronRight size={14} className="breadcrumb-sep" />
          <span>{site?.name || id}</span>
        </div>

        {siteFetch.error && <ErrorState message={siteFetch.error} onRetry={siteFetch.refetch} />}

        {/* Key stats */}
        <div className="detail-stats">
          <DetailStat label="Status" loading={siteFetch.loading}>
            {site && <StatusPill status={site.status} />}
          </DetailStat>
          <DetailStat label="HTTP Code" loading={siteFetch.loading}>
            {site?.last_http_code ?? '—'}
          </DetailStat>
          <DetailStat label="Last Response" loading={siteFetch.loading}>
            {formatMs(site?.last_response_ms)}
          </DetailStat>
          <DetailStat label="Last Checked" loading={siteFetch.loading}>
            <span style={{ fontSize: 14, fontFamily: 'var(--font-ui)' }}>
              {formatRelativeTime(site?.last_checked_at)}
            </span>
          </DetailStat>
        </div>

        {/* Response time chart */}
        <div className="card card-pad" style={{ marginBottom: 'var(--space-5)' }}>
          <div className="card-header">
            <span className="card-title">Response Time</span>
          </div>
          <ResponseTimeChart
            data={chartFetch.data?.data}
            range={range}
            loading={chartFetch.loading}
            error={chartFetch.error}
            onRetry={chartFetch.refetch}
          />
        </div>

        {/* Recent incidents */}
        {incidents.length > 0 && (
          <div className="card" style={{ marginBottom: 'var(--space-5)', overflow: 'hidden' }}>
            <div className="card-header" style={{ padding: 'var(--space-5) var(--space-6)' }}>
              <span className="card-title">Recent Incidents</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Type</th>
                  <th>Started</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => {
                  const dur = inc.resolved_at
                    ? new Date(inc.resolved_at) - new Date(inc.started_at)
                    : Date.now() - new Date(inc.started_at);
                  return (
                    <tr
                      key={inc.id}
                      onClick={() => setOpenIncidentId(inc.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <span className={`badge ${inc.status === 'OPEN' ? 'open' : 'resolved'}`}>
                          {inc.status}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{inc.failure_type || '—'}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{formatLocalTime(inc.started_at)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {formatDuration(dur)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Check history */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card-header" style={{ padding: 'var(--space-5) var(--space-6)' }}>
            <span className="card-title">Check History</span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {results.length} checks in range
            </span>
          </div>

          {resultsFetch.loading ? (
            <div style={{ padding: '0 var(--space-5)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className="skeleton-row" style={{ width: '100%', marginBottom: 2 }} />
              ))}
            </div>
          ) : resultsFetch.error ? (
            <div style={{ padding: 'var(--space-5)' }}>
              <ErrorState message={resultsFetch.error} onRetry={resultsFetch.refetch} />
            </div>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Status</th>
                    <th>HTTP</th>
                    <th>Response</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {pageResults.map((r) => (
                    <tr key={r.id}>
                      <td style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)' }}>
                        {formatLocalTime(r.checked_at)}
                      </td>
                      <td><StatusPill status={r.status} /></td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {r.http_code ?? '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {formatMs(r.response_ms)}
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                        {r.error_type || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {totalPages > 1 && (
                <div className="pagination">
                  <span className="pagination-info">
                    Page {page} of {totalPages}
                  </span>
                  <div className="pagination-controls">
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={page === 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      Prev
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={page === totalPages}
                      onClick={() => setPage((p) => p + 1)}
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

      {openIncidentId && (
        <IncidentPanel incidentId={openIncidentId} onClose={() => setOpenIncidentId(null)} />
      )}
    </>
  );
}
