import { describe, it, expect } from 'vitest';
import {
  formatMs,
  formatRelativeTime,
  formatDuration,
  formatUptime,
  parseRange,
  formatChartTime,
} from '../utils/formatters';

describe('formatMs', () => {
  it('null → em-dash', () => expect(formatMs(null)).toBe('—'));
  it('0 ms', () => expect(formatMs(0)).toBe('0 ms'));
  it('123 ms', () => expect(formatMs(123)).toBe('123 ms'));
  it('999 ms', () => expect(formatMs(999)).toBe('999 ms'));
  it('1000 ms → 1.00 s', () => expect(formatMs(1000)).toBe('1.00 s'));
  it('1500 ms → 1.50 s', () => expect(formatMs(1500)).toBe('1.50 s'));
  it('10000 ms → 10.00 s', () => expect(formatMs(10000)).toBe('10.00 s'));
});

describe('formatDuration', () => {
  it('null → em-dash', () => expect(formatDuration(null)).toBe('—'));
  it('45s', () => expect(formatDuration(45000)).toBe('45s'));
  it('65s → 1m 5s', () => expect(formatDuration(65000)).toBe('1m 5s'));
  it('3660s → 1h 1m', () => expect(formatDuration(3660000)).toBe('1h 1m'));
  it('1 day', () => expect(formatDuration(86400000)).toBe('1d 0h 0m'));
});

describe('formatUptime', () => {
  it('null → em-dash', () => expect(formatUptime(null)).toBe('—'));
  it('100 → 100.00%', () => expect(formatUptime(100)).toBe('100.00%'));
  it('99.98 → 99.98%', () => expect(formatUptime(99.98)).toBe('99.98%'));
  it('0 → 0.00%', () => expect(formatUptime(0)).toBe('0.00%'));
});

describe('parseRange', () => {
  it('24h → 24', () => expect(parseRange('24h')).toBe(24));
  it('7d → 168', () => expect(parseRange('7d')).toBe(168));
  it('30d → 720', () => expect(parseRange('30d')).toBe(720));
  it('unknown defaults to 24', () => expect(parseRange('bogus')).toBe(24));
});

describe('formatRelativeTime', () => {
  it('null → em-dash', () => expect(formatRelativeTime(null)).toBe('—'));
  it('recent → just now', () => {
    const d = new Date(Date.now() - 10000).toISOString();
    expect(formatRelativeTime(d)).toBe('just now');
  });
  it('2 minutes ago', () => {
    const d = new Date(Date.now() - 120000).toISOString();
    expect(formatRelativeTime(d)).toBe('2 min ago');
  });
});

describe('formatChartTime', () => {
  it('returns non-empty string for 24h range', () => {
    const result = formatChartTime(new Date().toISOString(), '24h');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });
  it('empty string for null input', () => {
    expect(formatChartTime(null, '24h')).toBe('');
  });
});
