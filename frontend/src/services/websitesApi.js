import api from './api';

export const websitesApi = {
  list:    ()                   => api.get('/api/websites').then((r) => r.data),
  create:  (body)               => api.post('/api/websites', body).then((r) => r.data),
  getOne:  (id)                 => api.get(`/api/websites/${id}`).then((r) => r.data),
  update:  (id, body)           => api.put(`/api/websites/${id}`, body).then((r) => r.data),
  remove:  (id)                 => api.delete(`/api/websites/${id}`).then((r) => r.data),
  getResults: (id, range = '24h') =>
    api.get(`/api/websites/${id}/results`, { params: { range } }).then((r) => r.data),
};
