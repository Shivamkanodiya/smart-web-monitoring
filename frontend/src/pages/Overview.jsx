import { useState, useCallback } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Globe, ArrowUp, ArrowDown, Activity, AlertTriangle, Info, ShieldAlert,
  CheckCircle2, Eye,
} from 'lucide-react';
import { Header }             from '../components/layout/Header';
import { StatCard }           from '../components/ui/StatCard';
import { ResponseTimeChart }  from '../components/charts/ResponseTimeChart';
import { StatusPill }         from '../components/ui/StatusPill';
import { SslPill }            from '../components/ui/SslPill';
import { IncidentPanel }      from '../components/incidents/IncidentPanel';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { EmptyState }         from '../components/ui/EmptyState';
import { ErrorState }         from '../components/ui/ErrorState';
import { useFetch }           from '../hooks/useFetch';
import { usePoll }            from '../hooks/usePoll';
import { dashboardApi }       from '../services/dashboardApi';
import { incidentsApi }       from '../services/incidentsApi';
import { notificationsApi }   from '../services/notificationsApi';
import { websitesApi }        from '../services/websitesApi';
import {
  formatMs, formatRelativeTime, formatLocalTime, formatDuration,
} from '../utils/formatters';

const STAT_ICONS = {
  total:     { icon: Globe,          bg: 'var(--blue-tint)',   color: 'var(--blue)'   },
  up:        { icon: ArrowUp,        bg: 'var(--green-tint)',  color: 'var(--green)'  },
  down:      { icon: ArrowDown,      bg: 'var(--red-tint)',    color: 'var(--red)'    },
  degraded:  { icon: Activity,       bg: 'var(--amber-tint)',  color: 'var(--amber)'  },
  incidents: { icon: AlertTriangle,  bg: 'var(--purple-tint)', color: 'var(--purple)' },
};

/** SSL Expiring Soon mini-panel */
function SslExpiringPanel() {
  const { data, loading } = useFetch(useCallback(() => dashboardApi.getSslExpiring(), []), []);
  const sites = data?.sites || [];

  if (!loading && sites.length === 0) return null;

  return (
    <div className="card card-pad" style={{ marginBottom: 'var(--space-5)', borderLeft: '3px solid var(--amber)' }}>
      <div className="card-header" style={{ marginBottom: 'var(--space-3)' }}>
        <span className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldAlert size={15} style={{ color: 'var(--amber)' }} />
          SSL Expiring Soon
        </span>
        <Link to="/websites" className="card-link">View all</Link>
      </div>
      {loading ? (
        <Skeleton style={{ height: 32 }} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {sites.map((s) => (
            <Link
              key={s.id}
              to={`/websites/${s.id}`}
              style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                textDecoration: 'none', color: 'var(--text-primary)',
              }}
            >
              <span style={{ flex: 1, fontSize: 'var(--text-sm)', fontWeight: 600 }}>{s.name}</span>
              <SslPill days_left={s.days_left} valid_to={s.valid_to} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const AVATAR_TONES = {
  UP:       { bg: 'var(--green-tint)', color: 'var(--green)' },
  DOWN:     { bg: 'var(--red-tint)',   color: 'var(--red)'   },
  DEGRADED: { bg: 'var(--amber-tint)', color: 'var(--amber)' },
  PAUSED:   { bg: 'var(--gray-tint)',  color: 'var(--gray)'  },
  PENDING:  { bg: 'var(--blue-tint)',  color: 'var(--blue)'  },
};

const TYPE_PILL = {
  api:       { label: 'API',       bg: 'var(--blue-tint)',   color: 'var(--blue)'   },
  tcp:       { label: 'TCP',       bg: 'var(--purple-tint)', color: 'var(--purple)' },
  heartbeat: { label: 'Heartbeat', bg: 'var(--amber-tint)',  color: 'var(--amber)'  },
};

function UptimeCard({ summary, loading }) {
  const pct = summary?.uptimePercent;
  const r = 46;
  const c = 2 * Math.PI * r;
  const clamped = pct != null ? Math.max(0, Math.min(100, pct)) : 0;
  const upLen   = (clamped / 100) * c;
  const downLen = c - upLen;
  const pctText = pct != null ? `${Number(pct.toFixed(1))}%` : '—';

  return (
    <div className="card card-pad" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div className="card-header">
        <span className="card-title">Overall Uptime</span>
        <span
          title="Uptime % = (UP + DEGRADED checks) / total checks × 100"
          style={{ cursor: 'help', color: 'var(--text-muted)' }}
        >
          <Info size={15} />
        </span>
      </div>
      {loading ? (
        <>
          <Skeleton style={{ height: 116, width: 116, borderRadius: '50%', marginBottom: 16 }} />
          <SkeletonText width="80%" />
        </>
      ) : (
        <>
          <div className="uptime-ring-row">
            <div className="uptime-ring-wrap" aria-label={`Overall uptime ${pctText}`}>
              <svg className="uptime-ring-svg" viewBox="0 0 116 116">
                <circle
                  cx="58" cy="58" r={r}
                  fill="none" stroke="var(--border)" strokeWidth="12"
                />
                {pct != null && downLen > 0.5 && (
                  <circle
                    cx="58" cy="58" r={r}
                    fill="none" stroke="var(--red)" strokeWidth="12"
                    strokeDasharray={`${downLen} ${c}`}
                    strokeDashoffset={-upLen}
                  />
                )}
                {pct != null && upLen > 0 && (
                  <circle
                    cx="58" cy="58" r={r}
                    fill="none" stroke="var(--green)" strokeWidth="12"
                    strokeDasharray={`${upLen} ${c}`}
                    strokeDashoffset={0}
                  />
                )}
              </svg>
              <div className="uptime-ring-center">
                <span className="uptime-ring-pct">{pctText}</span>
                <span className="uptime-ring-sub">Uptime</span>
              </div>
            </div>

            <div className="uptime-legend">
              <div className="uptime-legend-row">
                <span className="uptime-legend-label">
                  <span className="uptime-dot up" /> UP checks
                </span>
                <span className="uptime-meta-val">{summary?.goodChecks ?? '—'}</span>
              </div>
              <div className="uptime-legend-row">
                <span className="uptime-legend-label">
                  <span className="uptime-dot down" /> Down checks
                </span>
                <span className="uptime-meta-val">{summary?.downChecks ?? '—'}</span>
              </div>
              <div className="uptime-legend-row">
                <span className="uptime-legend-label">
                  <span className="uptime-dot total" /> Total checks
                </span>
                <span className="uptime-meta-val">{summary?.totalChecks ?? '—'}</span>
              </div>
            </div>
          </div>

          <div className="uptime-footer-meta">
            <span>Avg response: <strong>{formatMs(summary?.avgResponseMs)}</strong></span>
            <span>Range: <strong>{summary?.range ?? '—'}</strong></span>
          </div>
        </>
      )}
    </div>
  );
}

function MiniPanel({ title, to, children, loading }) {
  return (
    <div className="card card-pad">
      <div className="card-header">
        <span className="card-title">{title}</span>
        <Link to={to} className="card-link">View all</Link>
      </div>
      {children}
    </div>
  );
}

export default function Overview() {
  const { onMenuClick } = useOutletContext();
  const navigate = useNavigate();
  const [range, setRange]       = useState('24h');
  const [openIncident, setOpenIncident] = useState(null);

  // Summary
  const summaryFetch = useFetch(useCallback(() => dashboardApi.getSummary(range), [range]), [range]);
  usePoll(summaryFetch.refetch);

  // Chart
  const chartFetch = useFetch(useCallback(() => dashboardApi.getResponseTime(range), [range]), [range]);
  usePoll(chartFetch.refetch);

  // Websites mini-panel (top 5 worst status first)
  const wsFetch = useFetch(useCallback(() => websitesApi.list(), []), []);
  usePoll(wsFetch.refetch);

  // Recent incidents (top 5)
  const incFetch = useFetch(useCallback(() => incidentsApi.list({ limit: 5 }), []), []);
  usePoll(incFetch.refetch);

  // Recent notifications (top 5)
  const notifFetch = useFetch(useCallback(() => notificationsApi.list({ limit: 5 }), []), []);
  usePoll(notifFetch.refetch);

  const summary = summaryFetch.data;
  const ws      = summary?.websites;

  // Sort websites: DOWN first, then DEGRADED, then UP, then PENDING
  const STATUS_ORDER = { DOWN: 0, DEGRADED: 1, UP: 2, PENDING: 3 };
  const sortedSites = [...(wsFetch.data || [])].sort((a, b) =>
    (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)
  ).slice(0, 5);

  const incidents     = incFetch.data?.incidents   || [];
  const notifications = notifFetch.data?.notifications || [];

  const statCards = [
    { key: 'total',     label: 'Total Websites',  value: ws?.total,              to: '/websites' },
    { key: 'up',        label: 'Websites UP',      value: ws?.up,                 to: '/websites?status=UP' },
    { key: 'down',      label: 'Websites DOWN',    value: ws?.down,               to: '/websites?status=DOWN' },
    { key: 'degraded',  label: 'Degraded',         value: ws?.degraded,           to: '/websites?status=DEGRADED' },
    { key: 'incidents', label: 'Open Incidents',   value: summary?.openIncidents, to: '/incidents?status=OPEN' },
  ];

  return (
    <>
      <Header
        title="Overview"
        subtitle="Your monitoring command centre"
        rangeValue={range}
        onRangeChange={setRange}
        onMenuClick={onMenuClick}
      />

      <div className="app-content">
        {summaryFetch.error && (
          <ErrorState message={summaryFetch.error} onRetry={summaryFetch.refetch} />
        )}

        {/* Stat cards */}
        <div className="stat-cards-grid">
          {statCards.map(({ key, label, value, to }) => {
            const { icon: Icon, bg, color } = STAT_ICONS[key];
            return (
              <StatCard
                key={key}
                icon={<Icon size={20} />}
                label={label}
                value={value}
                iconBg={bg}
                iconColor={color}
                to={to}
                loading={summaryFetch.loading}
              />
            );
          })}
        </div>

        {/* Middle row */}
        <div className="overview-grid">
          <div className="card card-pad overview-chart-col">
            <div className="card-header">
              <span className="card-title">Avg Response Time</span>
              <Link to="/performance" className="card-link">View all</Link>
            </div>
            <ResponseTimeChart
              data={chartFetch.data?.data}
              range={range}
              loading={chartFetch.loading}
              error={chartFetch.error}
              onRetry={chartFetch.refetch}
            />
          </div>

          <div className="overview-uptime-col">
            <UptimeCard summary={summary} loading={summaryFetch.loading} />
          </div>
        </div>

        {/* SSL expiring soon */}
        <SslExpiringPanel />

        {/* Bottom section: Monitored Websites table + Recent Incidents & Recent Alerts */}
        <div className="card" style={{ marginTop: 'var(--space-5)', overflow: 'hidden' }}>
          <div className="card-header" style={{ padding: 'var(--space-5) var(--space-6)', marginBottom: 0 }}>
            <span className="card-title">Monitored Websites</span>
            <Link to="/websites" className="card-link">View all →</Link>
          </div>

          {wsFetch.loading ? (
            <div style={{ padding: 'var(--space-4) var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 36 }} />)}
            </div>
          ) : sortedSites.length === 0 ? (
            <EmptyState
              icon={Globe}
              title="No websites monitored yet"
              description="Add a website, API, TCP port, or heartbeat monitor on the Monitored Websites page."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Website Name</th>
                    <th>URL</th>
                    <th>Status</th>
                    <th>HTTP Code</th>
                    <th>Response Time</th>
                    <th>Last Checked</th>
                    <th style={{ width: 64 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedSites.map((w) => {
                    const isPaused    = !!w.is_paused;
                    const isTcp       = w.type === 'tcp';
                    const isHeartbeat = w.type === 'heartbeat';
                    const effStatus   = isPaused ? 'PAUSED' : (w.status || 'PENDING');
                    const tone        = AVATAR_TONES[effStatus] || AVATAR_TONES.PENDING;
                    const typePill    = TYPE_PILL[w.type];
                    const targetLabel = isTcp
                      ? `${w.url || ''}:${w.port || ''}`
                      : isHeartbeat
                        ? '(heartbeat)'
                        : (w.url || '—');

                    return (
                      <tr
                        key={w.id}
                        onClick={() => navigate(`/websites/${w.id}`)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                            <span className="site-avatar" style={{ background: tone.bg, color: tone.color }}>
                              {w.name?.[0] || '?'}
                            </span>
                            <span style={{ fontWeight: 600 }}>{w.name}</span>
                            {typePill && (
                              <span style={{
                                padding: '1px 7px', borderRadius: 'var(--radius-pill)',
                                fontSize: 10, fontWeight: 700,
                                background: typePill.bg, color: typePill.color,
                              }}>
                                {typePill.label}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="cell-url" title={targetLabel}>
                            {targetLabel}
                          </span>
                        </td>
                        <td><StatusPill status={effStatus} /></td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                          {isPaused || isTcp || isHeartbeat ? '—' : (w.last_http_code ?? '—')}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                          {isPaused ? '—' : formatMs(w.last_response_ms)}
                        </td>
                        <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                          {formatRelativeTime(w.last_checked_at)}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <Link
                            to={`/websites/${w.id}`}
                            className="action-btn"
                            title="View details"
                            aria-label={`View ${w.name}`}
                            style={{ display: 'inline-flex' }}
                          >
                            <Eye size={15} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="overview-bottom-grid">
          {/* Recent Incidents */}
          <MiniPanel title="Recent Incidents" to="/incidents">
            {incFetch.loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 40 }} />)}
              </div>
            ) : incidents.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No incidents — all good</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {incidents.map((inc) => {
                  const isOpen = inc.status === 'OPEN';
                  const detail = inc.http_code
                    ? `HTTP ${inc.http_code}${inc.failure_type ? ` · ${inc.failure_type}` : ''}`
                    : (inc.failure_type || (isOpen ? 'Outage detected' : 'Resolved'));
                  return (
                    <div
                      key={inc.id}
                      onClick={() => setOpenIncident(inc.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                        cursor: 'pointer', padding: 'var(--space-2) 0',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <span style={{
                        width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: isOpen ? 'var(--red-tint)' : 'var(--green-tint)',
                        color: isOpen ? 'var(--red)' : 'var(--green)',
                      }}>
                        {isOpen ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {inc.website_name}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {detail} · {formatLocalTime(inc.started_at)}
                          {inc.duration_ms != null && ` · ${isOpen ? `Ongoing (${formatDuration(inc.duration_ms)})` : `Duration: ${formatDuration(inc.duration_ms)}`}`}
                        </div>
                      </div>
                      <span className={`badge ${isOpen ? 'open' : 'resolved'}`} style={{ flexShrink: 0 }}>
                        {inc.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </MiniPanel>

          {/* Recent Alerts */}
          <MiniPanel title="Recent Alerts" to="/notifications">
            {notifFetch.loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 40 }} />)}
              </div>
            ) : notifications.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No alerts sent yet</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                      padding: 'var(--space-2) 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span style={{
                      width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                      background: n.delivery_status === 'sent' ? 'var(--green)' : 'var(--red)',
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {n.website_name || 'Test'}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                        {n.type} · {n.channel}
                      </div>
                    </div>
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', flexShrink: 0 }}>
                      {formatRelativeTime(n.sent_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </MiniPanel>
        </div>
      </div>

      {openIncident && (
        <IncidentPanel incidentId={openIncident} onClose={() => setOpenIncident(null)} />
      )}
    </>
  );
}
