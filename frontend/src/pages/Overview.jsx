import { useState, useCallback } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  Globe, ArrowUp, ArrowDown, Activity, AlertTriangle, Info, ShieldAlert,
} from 'lucide-react';
import { Header }             from '../components/layout/Header';
import { StatCard }           from '../components/ui/StatCard';
import { ResponseTimeChart }  from '../components/charts/ResponseTimeChart';
import { StatusPill }         from '../components/ui/StatusPill';
import { SslPill }            from '../components/ui/SslPill';
import { IncidentPanel }      from '../components/incidents/IncidentPanel';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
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

function UptimeCard({ summary, loading }) {
  const pct = summary?.uptimePercent;
  return (
    <div className="card card-pad" style={{ height: '100%' }}>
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
          <Skeleton style={{ height: 44, width: 120, marginBottom: 12 }} />
          <Skeleton style={{ height: 8, marginBottom: 20 }} />
          <SkeletonText width="80%" />
        </>
      ) : (
        <>
          <div className="uptime-pct">{pct != null ? `${pct.toFixed(2)}%` : '—'}</div>
          <div className="progress-bar-wrap">
            <div className="progress-bar-fill" style={{ width: pct != null ? `${Math.min(pct, 100)}%` : '0%' }} />
          </div>
          <div className="uptime-meta">
            <div className="uptime-meta-row">
              <span className="uptime-meta-label">Total checks</span>
              <span className="uptime-meta-val">{summary?.totalChecks ?? '—'}</span>
            </div>
            <div className="uptime-meta-row">
              <span className="uptime-meta-label">Avg response</span>
              <span className="uptime-meta-val">{formatMs(summary?.avgResponseMs)}</span>
            </div>
            <div className="uptime-meta-row">
              <span className="uptime-meta-label">Range</span>
              <span className="uptime-meta-val">{summary?.range ?? '—'}</span>
            </div>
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

        {/* Bottom panels */}
        <div className="overview-grid" style={{ marginTop: 'var(--space-5)' }}>

          {/* Websites mini panel */}
          <div className="overview-websites-col">
            <MiniPanel title="Websites" to="/websites">
              {wsFetch.loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 32 }} />)}
                </div>
              ) : sortedSites.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No websites yet</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {sortedSites.map((w) => (
                    <div
                      key={w.id}
                      onClick={() => navigate(`/websites/${w.id}`)}
                      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                        cursor: 'pointer', padding: '4px 0' }}
                    >
                      <StatusPill status={w.status} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, truncate: 'ellipsis',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {w.name}
                        </div>
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', flexShrink: 0 }}>
                        {formatMs(w.last_response_ms)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </MiniPanel>
          </div>

          {/* Incidents mini panel */}
          <div className="overview-incidents-col">
            <MiniPanel title="Recent Incidents" to="/incidents">
              {incFetch.loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 32 }} />)}
                </div>
              ) : incidents.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No incidents — all good 🎉</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {incidents.map((inc) => (
                    <div
                      key={inc.id}
                      onClick={() => setOpenIncident(inc.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                        cursor: 'pointer', padding: '4px 0' }}
                    >
                      <span className={`badge ${inc.status === 'OPEN' ? 'open' : 'resolved'}`} style={{ flexShrink: 0 }}>
                        {inc.status}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {inc.website_name}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {formatRelativeTime(inc.started_at)}
                        </div>
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', flexShrink: 0 }}>
                        {formatDuration(inc.duration_ms)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </MiniPanel>
          </div>

          {/* Notifications mini panel */}
          <div className="overview-notif-col">
            <MiniPanel title="Recent Alerts" to="/notifications">
              {notifFetch.loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {[...Array(3)].map((_, i) => <Skeleton key={i} style={{ height: 32 }} />)}
                </div>
              ) : notifications.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No alerts sent yet</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  {notifications.map((n) => (
                    <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: '4px 0' }}>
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
      </div>

      {openIncident && (
        <IncidentPanel incidentId={openIncident} onClose={() => setOpenIncident(null)} />
      )}
    </>
  );
}
