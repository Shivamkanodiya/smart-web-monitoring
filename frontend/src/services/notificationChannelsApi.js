import api from './api';

export const notificationChannelsApi = {
  list:    ()            => api.get('/api/notification-channels').then((r) => r.data),
  create:  (body)        => api.post('/api/notification-channels', body).then((r) => r.data),
  update:  (id, body)    => api.put(`/api/notification-channels/${id}`, body).then((r) => r.data),
  remove:  (id)          => api.delete(`/api/notification-channels/${id}`),
  test:    (id)          => api.post(`/api/notification-channels/${id}/test`).then((r) => r.data),
};
