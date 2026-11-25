import api from './api';

export const incidentsApi = {
  list: (params = {}) =>
    api.get('/api/incidents', { params }).then((r) => r.data),
  getOne: (id) =>
    api.get(`/api/incidents/${id}`).then((r) => r.data),
};
