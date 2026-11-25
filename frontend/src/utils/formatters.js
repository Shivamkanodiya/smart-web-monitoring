/**
 * formatters.js  –  Pure display helpers (no side-effects, easy to test)
 */

export function formatMs(ms) {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatRelativeTime(date) {
  if (!date) return '—';
  const d = new Date(date);
  const diff = Date.now() - d.getTime();
  const sec  = Math.floor(diff / 1000);
  const min  = Math.floor(sec / 60);
  const hr   = Math.floor(min / 60);
  const day  = Math.floor(hr  / 24);
  if (sec < 60)  return 'just now';
  if (min < 60)  return `${min} min ago`;
  if (hr  < 24)  return `${hr} hr ago`;
  return `${day} day${day !== 1 ? 's' : ''} ago`;
}

export function formatLocalTime(date) {
  if (!date) return '—';
  return new Date(date).toLocaleString(undefined, {
    month: 'short',
    day:   'numeric',
    hour:  '2-digit',
    minute:'2-digit',
  });
}

export function formatUptime(pct) {
  if (pct == null) return '—';
  return `${pct.toFixed(2)}%`;
}

export function formatDuration(ms) {
  if (ms == null) return '—';
  const totalSec = Math.floor(ms / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hr  = Math.floor(totalSec / 3600) % 24;
  const day = Math.floor(totalSec / 86400);
  if (day > 0) return `${day}d ${hr}h ${min}m`;
  if (hr  > 0) return `${hr}h ${min}m`;
  if (min > 0) return `${min}m ${sec}s`;
  return `${sec}s`;
}

/** Convert range string to hours number */
export function parseRange(str) {
  if (str === '7d')  return 7 * 24;
  if (str === '30d') return 30 * 24;
  return 24; // '24h' default
}

/** Format a bucket timestamp for chart axis labels */
export function formatChartTime(isoStr, range) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (range === '24h') {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
