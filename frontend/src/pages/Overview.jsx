import { useState, useCallback } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Globe, ArrowUp, ArrowDown, Activity, AlertTriangle,
  TrendingUp, Info,
} from 'lucide-react';
import { Header }             from '../components/layout/Header';
import { StatCard }           from '../components/ui/StatCard';
import { ResponseTimeChart }  from '../components/charts/ResponseTimeChart';
import { StatusPill }         from '../components/ui/StatusPill';
import { IncidentPanel }      from '../components/incidents/IncidentPanel';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { ErrorState }         from '../components/ui/ErrorState';
import { useFetch }           from '../hooks/useFetch';
import { usePoll }            from '../hooks/usePoll';
import { dashboardApi }       from '../services/dashboardApi';
import {
  formatMs, formatRelativeTime, formatUptime, formatDuration,
} from '../utils/formatters';

// Status-colour icon helpers
const STAT_ICONS = {
  total:    { icon: Globe,          bg: 'var(--blue-tint)',   color: 'var(--blue)'   },
  up:       { icon: ArrowUp,        bg: 'var(--green-tint)',  color: 'var(--green)'  },
  down:     { icon: ArrowDown,      bg: 'var(--red-tint)',    color: 'var(--red)'    },
  degraded: { icon: Activity,       bg: 'var(--amber-tint)',  color: 'var(--amber)'  },
  incidents:{ icon: AlertTriangle,  bg: 'var(--purple-tint)', color: 'var(--purple)' },
};

function UptimeCard({ summary, loading }) {
  const pct = summary?.uptimePercent;

  return (
    <div className="card card-pad" style={{ height: '100%' }}>
      <div className="card-header">
        <span className="card-title">Overall Uptime</span>
        <span
          title="Uptime % = (UP + DEGRADED checks) / total checks × 100. Downtime = DOWN checks × interval."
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
            <div
              className="progress-bar-fill"
              style={{ width: pct != null ? `${pct}%` : '0%' }}
            />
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

export default function Overview() {
  const { onMenuClick } = useOutletContext();
  const [range, setRange] = useState('24h');
  const [openIncident, setOpenIncident] = useState(null);

  // Summary
  const summaryFetch = useFetch(
    useCallback(() => dashboardApi.getSummary(range), [range]),
    [range]
  );
  usePoll(summaryFetch.refetch);

  // Response time chart
  const chartFetch = useFetch(
    useCallback(() => dashboardApi.getResponseTime(range), [range]),
    [range]
  );
  usePoll(chartFetch.refetch);

  const summary = summaryFetch.data;
  const ws      = summary?.websites;

  const statCards = [
    { key: 'total',    label: 'Total Websites',   value: ws?.total,         to: '/websites'           },
    { key: 'up',       label: 'Websites UP',       value: ws?.up,            to: '/websites?status=UP' },
    { key: 'down',     label: 'Websites DOWN',     value: ws?.down,          to: '/websites?status=DOWN' },
    { key: 'degraded', label: 'Degraded',          value: ws?.degraded,      to: '/websites?status=DEGRADED' },
    { key: 'incidents',label: 'Open Incidents',    value: summary?.openIncidents, to: '/incidents' },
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

        {/* Middle row: chart + uptime */}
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
      </div>

      {openIncident && (
        <IncidentPanel incidentId={openIncident} onClose={() => setOpenIncident(null)} />
      )}
    </>
  );
}
