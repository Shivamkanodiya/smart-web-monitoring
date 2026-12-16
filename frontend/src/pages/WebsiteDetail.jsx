import { useState, useCallback } from 'react';
import { useParams, Link, useOutletContext } from 'react-router-dom';
import {
  ChevronRight, PauseCircle, PlayCircle, Plus, Trash2, Download, Key, Copy, Check,
} from 'lucide-react';
import { Header }                from '../components/layout/Header';
import { ResponseTimeChart }     from '../components/charts/ResponseTimeChart';
import { StatusPill }            from '../components/ui/StatusPill';
import { SslPill }               from '../components/ui/SslPill';
import { TimingBar }             from '../components/ui/TimingBar';
import { IncidentPanel }         from '../components/incidents/IncidentPanel';
import { Skeleton }              from '../components/ui/Skeleton';
import { ErrorState }            from '../components/ui/ErrorState';
import { ConfirmDialog }         from '../components/ui/ConfirmDialog';
import { MaintenanceWindowForm } from '../components/websites/MaintenanceWindowForm';
import { useFetch }              from '../hooks/useFetch';
import { usePoll }               from '../hooks/usePoll';
import { websitesApi, downloadCsv } from '../services/websitesApi';
import { incidentsApi }          from '../services/incidentsApi';
import { dashboardApi }          from '../services/dashboardApi';
import { useToast }              from '../components/ui/ToastContext';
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

/** Copy-to-clipboard helper button */
function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  }
  return (
    <button
      className="btn btn-secondary btn-sm"
      onClick={handleCopy}
      style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 64 }}
    >
      {copied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> {label}</>}
    </button>
  );
}

function MWSection({ siteId, toast }) {
  const [showForm, setShowForm] = useState(false);
  const [delTarget, setDelTarget] = useState(null);
  const [saving,  setSaving]  = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data, loading, refetch } = useFetch(
    useCallback(() => websitesApi.listMaintenance(siteId), [siteId]),
    [siteId]
  );
  const windows = data?.windows || [];
  const now = Date.now();

  async function handleAdd(body) {
    setSaving(true);
    try {
      await websitesApi.createMaintenance(siteId, body);
      toast.success('Maintenance window added');
      setShowForm(false);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add window');
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await websitesApi.deleteMaintenance(siteId, delTarget.id);
      toast.success('Maintenance window deleted');
      setDelTarget(null);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete window');
    } finally { setDeleting(false); }
  }

  return (
    <div className="card card-pad" style={{ marginBottom: 'var(--space-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <span className="card-title">Maintenance Windows</span>
        <button className="btn btn-secondary btn-sm" onClick={() => setShowForm(true)}>
          <Plus size={14} /> Add Window
        </button>
      </div>

      {loading ? (
        <Skeleton style={{ height: 48 }} />
      ) : windows.length === 0 ? (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          No maintenance windows scheduled.
        </p>
      ) : (
        <div className="mw-list">
          {windows.map((w) => {
            const isActive = new Date(w.starts_at) <= now && new Date(w.ends_at) >= now;
            return (
              <div key={w.id} className="mw-row">
                <div className="mw-row-info">
                  <span className="mw-label">
                    {formatLocalTime(w.starts_at)} → {formatLocalTime(w.ends_at)}
                  </span>
                  {isActive && (
                    <span className="mw-active-badge">● Active now</span>
                  )}
                </div>
                <button
                  className="action-btn danger"
                  title="Delete window"
                  onClick={() => setDelTarget(w)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <MaintenanceWindowForm
          onSave={handleAdd}
          onClose={() => setShowForm(false)}
          loading={saving}
        />
      )}

      {delTarget && (
        <ConfirmDialog
          title="Delete Maintenance Window"
          message={`Delete the window from ${formatLocalTime(delTarget.starts_at)} to ${formatLocalTime(delTarget.ends_at)}?`}
          onConfirm={handleDelete}
          onClose={() => setDelTarget(null)}
          loading={deleting}
        />
      )}
    </div>
  );
}

export default function WebsiteDetail() {
  const { id } = useParams();
  const { onMenuClick } = useOutletContext();
  const toast = useToast();
  const [range, setRange] = useState('24h');
  const [openIncidentId, setOpenIncidentId] = useState(null);
  const [page, setPage] = useState(1);
  const [pausing, setPausing] = useState(false);
  const [exporting, setExporting] = useState(false);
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

  const site      = siteFetch.data?.website;
  const ssl       = siteFetch.data?.ssl;
  const results   = resultsFetch.data || [];
  const incidents = incidentsFetch.data?.incidents || [];

  const pageResults = results.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const totalPages  = Math.ceil(results.length / PER_PAGE);

  const isPaused    = !!site?.is_paused;
  const isHeartbeat = site?.type === 'heartbeat';
  const isTcp       = site?.type === 'tcp';
  const displayStatus = isPaused ? 'PAUSED' : site?.status;

  const apiOrigin = (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/+$/, '');

  // Heartbeat ping URL (backend serves at /api/heartbeat/:token)
  const heartbeatPingUrl = site?.heartbeat_token
    ? `${apiOrigin}/api/heartbeat/${site.heartbeat_token}`
    : null;

  // Badge markdown snippet for public sites
  const badgeUrl = site?.is_public
    ? `${apiOrigin}/api/public/badge/${id}.svg`
    : null;
  const badgeMarkdown = badgeUrl
    ? `![${site?.name} uptime](${badgeUrl})`
    : null;

  async function handleTogglePause() {
    if (!site) return;
    setPausing(true);
    try {
      await websitesApi.pause(id, !isPaused);
      toast.success(isPaused ? `${site.name} resumed` : `${site.name} paused`);
      await siteFetch.refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update pause state');
    } finally { setPausing(false); }
  }

  async function handleExport() {
    setExporting(true);
    try {
      await downloadCsv('/api/export/results.csv', { website_id: id, range }, `results-${id}-${range}.csv`);
    } catch {
      toast.error('Export failed');
    } finally { setExporting(false); }
  }

  return (
    <>
      <Header
        title={site?.name || 'Monitor Details'}
        subtitle={isTcp ? `${site?.url}:${site?.port}` : isHeartbeat ? 'Heartbeat monitor' : site?.url}
        rangeValue={range}
        onRangeChange={setRange}
        onMenuClick={onMenuClick}
      />

      <div className="app-content">
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <Link to="/websites">Monitors</Link>
          <ChevronRight size={14} className="breadcrumb-sep" />
          <span>{site?.name || id}</span>
        </div>

        {siteFetch.error && <ErrorState message={siteFetch.error} onRetry={siteFetch.refetch} />}

        {/* Action row */}
        {site && (
          <div className="detail-action-row">
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleTogglePause}
              disabled={pausing}
              style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              {isPaused
                ? <><PlayCircle size={14} /> Resume monitoring</>
                : <><PauseCircle size={14} /> Pause monitoring</>
              }
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleExport}
              disabled={exporting}
              style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
            >
              <Download size={14} /> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
            {site.expected_keyword && (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 'var(--text-xs)', color: 'var(--blue)',
                background: 'var(--blue-tint)', border: '1px solid rgba(37,99,235,.2)',
                borderRadius: 'var(--radius-pill)', padding: '4px 10px',
              }}>
                <Key size={11} />
                Keyword: <code style={{ fontFamily: 'var(--font-mono)' }}>{site.expected_keyword}</code>
              </span>
            )}
            {site.expected_status && (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 'var(--text-xs)', color: 'var(--purple)',
                background: 'var(--purple-tint)', border: '1px solid rgba(124,58,237,.2)',
                borderRadius: 'var(--radius-pill)', padding: '4px 10px',
              }}>
                Expected: <code style={{ fontFamily: 'var(--font-mono)' }}>{site.expected_status}</code>
              </span>
            )}
          </div>
        )}

        {/* Key stats */}
        <div className="detail-stats">
          <DetailStat label="Status" loading={siteFetch.loading}>
            {site && <StatusPill status={displayStatus} />}
          </DetailStat>

          {!isTcp && !isHeartbeat && (
            <DetailStat label="HTTP Code" loading={siteFetch.loading}>
              {isPaused ? '—' : (site?.last_http_code ?? '—')}
            </DetailStat>
          )}

          {isTcp && (
            <DetailStat label="Port" loading={siteFetch.loading}>
              {site?.port ?? '—'}
            </DetailStat>
          )}

          {isHeartbeat && (
            <DetailStat label="Last Ping" loading={siteFetch.loading}>
              <span style={{ fontSize: 14, fontFamily: 'var(--font-ui)' }}>
                {formatRelativeTime(site?.last_heartbeat_at) || 'Never'}
              </span>
            </DetailStat>
          )}

          <DetailStat label="Last Response" loading={siteFetch.loading}>
            {isPaused ? '—' : formatMs(site?.last_response_ms)}
          </DetailStat>

          <DetailStat label="Last Checked" loading={siteFetch.loading}>
            <span style={{ fontSize: 14, fontFamily: 'var(--font-ui)' }}>
              {formatRelativeTime(site?.last_checked_at)}
            </span>
          </DetailStat>

          {ssl && (
            <DetailStat label="SSL Certificate" loading={siteFetch.loading}>
              <SslPill days_left={ssl.days_left} valid_to={ssl.valid_to} />
              {ssl.issuer && (
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
                  {ssl.issuer}
                </div>
              )}
            </DetailStat>
          )}
        </div>

        {/* Heartbeat ping URL */}
        {isHeartbeat && heartbeatPingUrl && (
          <div className="card card-pad" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="card-header" style={{ marginBottom: 'var(--space-3)' }}>
              <span className="card-title">Ping URL</span>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
              Call this URL from your cron job or script to record a heartbeat. GET or POST are both accepted.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
              <code style={{
                flex: 1, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)',
                background: 'var(--bg-secondary)', padding: '8px 12px',
                borderRadius: 'var(--radius-sm)', wordBreak: 'break-all',
                border: '1px solid var(--border)',
              }}>
                {heartbeatPingUrl}
              </code>
              <CopyButton text={heartbeatPingUrl} label="Copy" />
            </div>
            <span className="form-hint" style={{ marginTop: 'var(--space-2)' }}>
              Grace period: {site.heartbeat_grace_minutes} minute{site.heartbeat_grace_minutes !== 1 ? 's' : ''}.
              Check interval: {site.interval_minutes} minute{site.interval_minutes !== 1 ? 's' : ''}.
            </span>
          </div>
        )}

        {/* Badge snippet for public sites */}
        {site?.is_public && badgeMarkdown && (
          <div className="card card-pad" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="card-header" style={{ marginBottom: 'var(--space-3)' }}>
              <span className="card-title">Uptime Badge</span>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
              Embed this badge in your README or website:
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
              <code style={{
                flex: 1, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)',
                background: 'var(--bg-secondary)', padding: '8px 12px',
                borderRadius: 'var(--radius-sm)', wordBreak: 'break-all',
                border: '1px solid var(--border)',
              }}>
                {badgeMarkdown}
              </code>
              <CopyButton text={badgeMarkdown} label="Copy" />
            </div>
            <div style={{ marginTop: 'var(--space-3)' }}>
              <img src={badgeUrl} alt={`${site.name} uptime badge`} style={{ height: 20 }} />
            </div>
          </div>
        )}

        {/* Response time chart (not for heartbeat) */}
        {!isHeartbeat && (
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
            {/* Timing breakdown for latest check */}
            {site && (site.last_dns_ms != null || site.last_connect_ms != null || site.last_ttfb_ms != null) && (
              <>
                <div style={{
                  borderTop: '1px solid var(--border)',
                  marginTop: 'var(--space-4)',
                  paddingTop: 'var(--space-3)',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  letterSpacing: '.04em',
                  textTransform: 'uppercase',
                }}>
                  Latest check breakdown
                </div>
                <TimingBar
                  dns_ms={site.last_dns_ms}
                  connect_ms={site.last_connect_ms}
                  tls_ms={site.last_tls_ms}
                  ttfb_ms={site.last_ttfb_ms}
                  total_ms={site.last_response_ms}
                />
              </>
            )}
          </div>
        )}

        {/* Maintenance windows */}
        {site && <MWSection siteId={id} toast={toast} />}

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
                    {!isTcp && !isHeartbeat && <th>HTTP</th>}
                    <th>Response</th>
                    <th>DNS</th>
                    <th>Connect</th>
                    {!isTcp && <th>TLS</th>}
                    <th>TTFB</th>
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
                      {!isTcp && !isHeartbeat && (
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                          {r.http_code ?? '—'}
                        </td>
                      )}
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                        {formatMs(r.response_ms)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {r.dns_ms != null ? `${r.dns_ms}ms` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {r.connect_ms != null ? `${r.connect_ms}ms` : '—'}
                      </td>
                      {!isTcp && (
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {r.tls_ms != null ? `${r.tls_ms}ms` : '—'}
                        </td>
                      )}
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {r.ttfb_ms != null ? `${r.ttfb_ms}ms` : '—'}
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
                  <span className="pagination-info">Page {page} of {totalPages}</span>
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
