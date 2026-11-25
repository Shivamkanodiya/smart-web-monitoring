import { useCallback, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { TrendingUp, TrendingDown, Zap, Clock, BarChart2 } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartTooltip,
  ResponsiveContainer,
} from 'recharts';
import { Header }            from '../components/layout/Header';
import { ResponseTimeChart } from '../components/charts/ResponseTimeChart';
import { Skeleton }          from '../components/ui/Skeleton';
import { EmptyState }        from '../components/ui/EmptyState';
import { ErrorState }        from '../components/ui/ErrorState';
import { useFetch }          from '../hooks/useFetch';
import { usePoll }           from '../hooks/usePoll';
import { dashboardApi }      from '../services/dashboardApi';
import { websitesApi }       from '../services/websitesApi';
import { formatMs, formatLocalTime } from '../utils/formatters';

function PerfCard({ icon, label, value, sub, change, loading }) {
  const isImproving = change != null && change < 0; // lower = faster = green
  const isWorse     = change != null && change > 0;

  return (
    <div className="card card-pad">
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
        <div style={{
          background: 'var(--blue-tint)', color: 'var(--blue)',
          borderRadius: 'var(--radius-sm)', padding: 'var(--space-2)',
          display: 'flex',
        }}>
          {icon}
        </div>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)',
          textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</span>
      </div>
      {loading ? (
        <Skeleton style={{ height: 36, width: 120 }} />
      ) : (
        <>
          <div style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--font-mono)', marginBottom: 'var(--space-2)' }}>
            {value}
          </div>
          {sub && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-2)' }}>
              {sub}
            </div>
          )}
          {change != null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--text-xs)', fontWeight: 600 }}
              className={isImproving ? 'change-down' : isWorse ? 'change-up' : ''}>
              {isImproving ? <TrendingDown size={13} /> : isWorse ? <TrendingUp size={13} /> : null}
              {isImproving ? `${Math.abs(change)}% faster vs prev period` :
               isWorse     ? `${change}% slower vs prev period` :
               'No change vs prev period'}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function BarTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--card-bg)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)', padding: '8px 14px',
      boxShadow: 'var(--shadow-hover)', fontSize: 'var(--text-sm)',
    }}>
      <div style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--blue)' }}>
        {payload[0].value} ms
      </div>
    </div>
  );
}

export default function Performance() {
  const { onMenuClick } = useOutletContext();
  const [range,     setRange]     = useState('24h');
  const [websiteId, setWebsiteId] = useState('');

  const { data: wsData } = useFetch(useCallback(() => websitesApi.list(), []), []);
  const websites = wsData || [];

  const { data, loading, error, refetch } = useFetch(
    useCallback(() =>
      dashboardApi.getPerformance(range, websiteId || null),
      [range, websiteId]
    ),
    [range, websiteId]
  );
  usePoll(refetch);

  const perWebsite = data?.perWebsite || [];
  const series     = data?.series     || [];
  const hasData    = !!data?.avgResponseMs;

  return (
    <>
      <Header
        title="Performance"
        subtitle="Response time trends and per-website breakdown"
        rangeValue={range}
        onRangeChange={setRange}
        onMenuClick={onMenuClick}
      />

      <div className="app-content">
        {/* Website filter */}
        <div className="filter-bar" style={{ marginBottom: 'var(--space-5)' }}>
          <select
            className="filter-select"
            value={websiteId}
            onChange={(e) => setWebsiteId(e.target.value)}
          >
            <option value="">All websites</option>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </div>

        {error && <ErrorState message={error} onRetry={refetch} />}

        {/* Summary cards */}
        <div className="perf-cards">
          <PerfCard
            icon={<Zap size={16} />}
            label="Avg Response Time"
            value={formatMs(data?.avgResponseMs)}
            change={data?.changePercent ?? null}
            loading={loading}
          />
          <PerfCard
            icon={<Clock size={16} />}
            label="Slowest Response"
            value={formatMs(data?.slowest?.responseMs)}
            sub={data?.slowest
              ? `${data.slowest.websiteName} · ${formatLocalTime(data.slowest.checkedAt)}`
              : undefined}
            loading={loading}
          />
          <PerfCard
            icon={<BarChart2 size={16} />}
            label="Websites tracked"
            value={perWebsite.length || (loading ? '—' : '0')}
            loading={loading}
          />
        </div>

        {/* Response time chart */}
        <div className="card card-pad" style={{ marginBottom: 'var(--space-5)' }}>
          <div className="card-header">
            <span className="card-title">Response Time Over Time</span>
          </div>
          {!loading && !hasData && series.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No data yet"
              description="Response time data appears after the first check cycle."
            />
          ) : (
            <ResponseTimeChart
              data={series}
              range={range}
              loading={loading}
              error={null}
            />
          )}
        </div>

        {/* Per-website bar chart */}
        <div className="card card-pad">
          <div className="card-header">
            <span className="card-title">Avg Response by Website</span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              slowest first
            </span>
          </div>

          {loading ? (
            <Skeleton style={{ height: 180 }} />
          ) : perWebsite.length === 0 ? (
            <EmptyState
              icon={BarChart2}
              title="No data yet"
              description="Add websites and wait for the first check cycle."
            />
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(120, perWebsite.length * 44)}>
              <BarChart
                data={perWebsite}
                layout="vertical"
                margin={{ top: 4, right: 60, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="0" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}ms`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={130}
                  tick={{ fontSize: 12, fill: 'var(--text-primary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartTooltip content={<BarTooltip />} />
                <Bar
                  dataKey="avg_ms"
                  fill="var(--blue)"
                  radius={[0, 4, 4, 0]}
                  label={{
                    position: 'right',
                    formatter: (v) => `${v} ms`,
                    fill: 'var(--text-muted)',
                    fontSize: 11,
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </>
  );
}
