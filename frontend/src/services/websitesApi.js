import api from './api';
import axios from 'axios';

/** Authenticated API calls */
export const websitesApi = {
  list:    ()                   => api.get('/api/websites').then((r) => Array.isArray(r.data) ? r.data : (r.data?.websites || [])),
  create:  (body)               => api.post('/api/websites', body).then((r) => r.data),
  getOne:  (id)                 => api.get(`/api/websites/${id}`).then((r) => r.data),
  update:  (id, body)           => api.put(`/api/websites/${id}`, body).then((r) => r.data),
  remove:  (id)                 => api.delete(`/api/websites/${id}`).then((r) => r.data),
  getResults: (id, range = '24h') =>
    api.get(`/api/websites/${id}/results`, { params: { range } }).then((r) => Array.isArray(r.data) ? r.data : (r.data?.results || [])),

  /** Phase 6 */
  pause:   (id, paused)         => api.patch(`/api/websites/${id}/pause`, { paused }).then((r) => r.data),

  listMaintenance:   (id)       => api.get(`/api/websites/${id}/maintenance`).then((r) => r.data),
  createMaintenance: (id, body) => api.post(`/api/websites/${id}/maintenance`, body).then((r) => r.data),
  deleteMaintenance: (id, wid)  => api.delete(`/api/websites/${id}/maintenance/${wid}`).then((r) => r.data),
};

/** Blob download helper (authenticated) */
export async function downloadCsv(url, params, filename) {
  const resp = await api.get(url, { params, responseType: 'blob' });
  const href = URL.createObjectURL(new Blob([resp.data], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}
