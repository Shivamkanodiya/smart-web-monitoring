import api from './api';

export const notificationsApi = {
  list: (params = {}) =>
    api.get('/api/notifications', { params }).then((r) => r.data),
};
