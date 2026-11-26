import api from './api';

export const apiKeysApi = {
  list:   ()        => api.get('/api/api-keys').then((r) => r.data),
  create: (label)   => api.post('/api/api-keys', { label }).then((r) => r.data),
  revoke: (id)      => api.delete(`/api/api-keys/${id}`).then((r) => r.data),
};
