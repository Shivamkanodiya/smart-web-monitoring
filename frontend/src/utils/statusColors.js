/**
 * statusColors.js  –  Map status strings to CSS variable references
 */

/** Returns the CSS variable name for the status text colour */
export function getStatusColor(status) {
  switch ((status || '').toUpperCase()) {
    case 'UP':          return 'var(--green)';
    case 'DOWN':        return 'var(--red)';
    case 'DEGRADED':    return 'var(--amber)';
    case 'MAINTENANCE': return 'var(--blue)';
    case 'PAUSED':      return 'var(--gray)';
    default:            return 'var(--gray)';
  }
}

/** Returns the CSS variable name for the status tint background */
export function getStatusBg(status) {
  switch ((status || '').toUpperCase()) {
    case 'UP':          return 'var(--green-tint)';
    case 'DOWN':        return 'var(--red-tint)';
    case 'DEGRADED':    return 'var(--amber-tint)';
    case 'MAINTENANCE': return 'var(--blue-tint)';
    case 'PAUSED':      return 'var(--gray-tint)';
    default:            return 'var(--gray-tint)';
  }
}

/** Returns a human-readable label */
export function getStatusLabel(status) {
  switch ((status || '').toUpperCase()) {
    case 'UP':          return 'UP';
    case 'DOWN':        return 'DOWN';
    case 'DEGRADED':    return 'DEGRADED';
    case 'PENDING':     return 'PENDING';
    case 'MAINTENANCE': return 'MAINTENANCE';
    case 'PAUSED':      return 'PAUSED';
    default:            return status || 'UNKNOWN';
  }
}

/** Returns the CSS class suffix for status pill */
export function getStatusClass(status) {
  switch ((status || '').toUpperCase()) {
    case 'UP':          return 'up';
    case 'DOWN':        return 'down';
    case 'DEGRADED':    return 'degraded';
    case 'MAINTENANCE': return 'maintenance';
    case 'PAUSED':      return 'paused';
    default:            return 'pending';
  }
}
