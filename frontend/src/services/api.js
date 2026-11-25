/**
 * api.js  –  Axios instance with token-in-memory and auto-refresh on 401.
 *
 * Access token is NEVER written to localStorage / sessionStorage / cookies.
 * The refresh token lives in an HttpOnly cookie managed by the backend.
 */
import axios from 'axios';

// ── Token store (module-level, never persisted) ──────────────────────────────
let accessToken = null;

export const setAccessToken  = (t) => { accessToken = t; };
export const getAccessToken  = ()  => accessToken;
export const clearAccessToken = () => { accessToken = null; };

// ── Main Axios instance ──────────────────────────────────────────────────────
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  withCredentials: true, // send refresh-token cookie
});

// Attach bearer token to every request
api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// ── Refresh helper (separate instance — avoids interceptor loop) ─────────────
const refreshAxios = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  withCredentials: true,
});

let refreshing = null; // shared promise so concurrent requests wait for one refresh

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        if (!refreshing) {
          refreshing = refreshAxios
            .post('/api/auth/refresh')
            .then((r) => {
              setAccessToken(r.data.accessToken);
              refreshing = null;
            })
            .catch((e) => {
              refreshing = null;
              throw e;
            });
        }
        await refreshing;
        original.headers.Authorization = `Bearer ${accessToken}`;
        return api(original);
      } catch {
        clearAccessToken();
        window.location.href = '/login';
        return Promise.reject(err);
      }
    }
    return Promise.reject(err);
  }
);

export default api;
