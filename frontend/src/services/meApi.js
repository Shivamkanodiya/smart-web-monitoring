import api from './api';

export const meApi = {
  get:            ()                              => api.get('/api/me').then((r) => r.data),
  updateName:     (name)                          => api.put('/api/me', { name }).then((r) => r.data),
  changePassword: (currentPassword, newPassword)  =>
    api.post('/api/me/change-password', { currentPassword, newPassword }).then((r) => r.data),
};
