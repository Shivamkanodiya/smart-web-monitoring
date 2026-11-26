import { useState } from 'react';

/** Stacked horizontal timing breakdown bar.
 * Props: dns_ms, connect_ms, tls_ms, ttfb_ms, total_ms (all nullable numbers)
 */
export function TimingBar({ dns_ms, connect_ms, tls_ms, ttfb_ms, total_ms }) {
  const [tooltip, setTooltip] = useState(null);

  // Filter out nulls
  const total = total_ms || (
    (dns_ms || 0) + (connect_ms || 0) + (tls_ms || 0) + (ttfb_ms || 0)
  );

  if (!total) return null;

  const segments = [
    { key: 'dns',     label: 'DNS',     ms: dns_ms,     color: 'var(--blue)'   },
    { key: 'connect', label: 'Connect', ms: connect_ms, color: 'var(--green)'  },
    { key: 'tls',     label: 'TLS',     ms: tls_ms,     color: 'var(--purple)' },
    { key: 'ttfb',    label: 'TTFB',    ms: ttfb_ms,    color: 'var(--amber)'  },
  ].filter((s) => s.ms != null && s.ms > 0);

  const sumSegments = segments.reduce((acc, s) => acc + s.ms, 0);
  const remaining   = Math.max(0, total - sumSegments);

  return (
    <div style={{ marginTop: 'var(--space-4)' }}>
      {/* Bar */}
      <div
        style={{
          height: 16,
          borderRadius: 'var(--radius-sm)',
          display: 'flex',
          overflow: 'hidden',
          background: 'var(--border)',
        }}
      >
        {segments.map((s) => (
          <div
            key={s.key}
            title={`${s.label}: ${s.ms} ms`}
            onMouseEnter={() => setTooltip(s.key)}
            onMouseLeave={() => setTooltip(null)}
            style={{
              width: `${(s.ms / total) * 100}%`,
              background: s.color,
              opacity: tooltip && tooltip !== s.key ? 0.5 : 1,
              transition: 'opacity .15s',
              cursor: 'default',
            }}
          />
        ))}
        {remaining > 0 && (
          <div
            title={`Other: ${remaining} ms`}
            style={{ flex: 1, background: 'var(--border-strong)' }}
          />
        )}
      </div>

      {/* Legend + table */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 'var(--space-3) var(--space-5)',
          marginTop: 'var(--space-3)',
          fontSize: 'var(--text-xs)',
          color: 'var(--text-muted)',
        }}
      >
        {segments.map((s) => (
          <span key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: 2,
                background: s.color,
                flexShrink: 0,
              }}
            />
            {s.label}:&nbsp;<strong style={{ fontFamily: 'var(--font-mono)' }}>{s.ms} ms</strong>
          </span>
        ))}
        <span>
          Total:&nbsp;<strong style={{ fontFamily: 'var(--font-mono)' }}>{total} ms</strong>
        </span>
      </div>
    </div>
  );
}
