import api from './api';

export const dashboardApi = {
  getSummary:      (range = '24h') =>
    api.get('/api/dashboard/summary',       { params: { range } }).then((r) => r.data),
  getResponseTime: (range = '24h') =>
    api.get('/api/dashboard/response-time', { params: { range } }).then((r) => r.data),
};
