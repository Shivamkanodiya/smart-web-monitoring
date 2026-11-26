import api from './api';

export const dashboardApi = {
  getSummary:      (range = '24h') =>
    api.get('/api/dashboard/summary',       { params: { range } }).then((r) => r.data),
  getResponseTime: (range = '24h') =>
    api.get('/api/dashboard/response-time', { params: { range } }).then((r) => r.data),
  getPerformance:  (range = '24h', website_id = null) =>
    api.get('/api/dashboard/performance',   { params: { range, ...(website_id ? { website_id } : {}) } }).then((r) => r.data),
  getSslExpiring: () =>
    api.get('/api/dashboard/ssl-expiring').then((r) => r.data),
};
