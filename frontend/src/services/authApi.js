import api, { setAccessToken } from './api';

export const authApi = {
  login:   (email, password) =>
    api.post('/api/auth/login', { email, password })
       .then((r) => { setAccessToken(r.data.accessToken); return r.data; }),

  signup:  (name, email, password) =>
    api.post('/api/auth/signup', { name, email, password })
       .then((r) => { setAccessToken(r.data.accessToken); return r.data; }),

  logout:  () => api.post('/api/auth/logout').finally(() => {}),

  refresh: () =>
    api.post('/api/auth/refresh')
       .then((r) => { setAccessToken(r.data.accessToken); return r.data; }),

  getMe:   () => api.get('/api/me').then((r) => r.data),
};
