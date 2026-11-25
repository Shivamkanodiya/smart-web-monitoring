import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, defs, linearGradient, stop,
} from 'recharts';
import { formatChartTime } from '../../utils/formatters';
import { SkeletonChart } from '../ui/Skeleton';
import { EmptyState }    from '../ui/EmptyState';
import { ErrorState }    from '../ui/ErrorState';
import { TrendingUp }    from 'lucide-react';

function CustomTooltip({ active, payload, label, range }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: 'var(--card-bg)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      padding: '8px 14px',
      boxShadow: 'var(--shadow-hover)',
      fontSize: 'var(--text-sm)',
    }}>
      <div style={{ color: 'var(--text-muted)', marginBottom: 4, fontSize: 'var(--text-xs)' }}>
        {formatChartTime(label, range)}
      </div>
      <div style={{ fontWeight: 700, color: 'var(--blue)', fontFamily: 'var(--font-mono)' }}>
        {payload[0].value} ms
      </div>
    </div>
  );
}

/**
 * ResponseTimeChart  –  Smooth area line chart of avg response time.
 */
export function ResponseTimeChart({ data, range, loading, error, onRetry }) {
  if (loading) return <SkeletonChart height={220} />;
  if (error)   return <ErrorState message={error} onRetry={onRetry} />;
  if (!data?.length) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No response data yet"
        description="Data appears after the first check cycle completes."
      />
    );
  }

  const formatted = data.map((d) => ({
    time:  d.time,
    avgMs: d.avgMs,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={formatted} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id="responseGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="var(--blue)" stopOpacity={0.18} />
            <stop offset="95%" stopColor="var(--blue)" stopOpacity={0}    />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="0" stroke="var(--border)" horizontal vertical={false} />
        <XAxis
          dataKey="time"
          tickFormatter={(v) => formatChartTime(v, range)}
          tick={{ fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-ui)' }}
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fontSize: 11, fill: 'var(--text-muted)', fontFamily: 'var(--font-ui)' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}ms`}
          width={52}
        />
        <Tooltip content={<CustomTooltip range={range} />} />
        <Area
          type="monotone"
          dataKey="avgMs"
          stroke="var(--blue)"
          strokeWidth={2}
          fill="url(#responseGrad)"
          dot={false}
          activeDot={{ r: 4, fill: 'var(--blue)', strokeWidth: 0 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
