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

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// ── Main Axios instance ──────────────────────────────────────────────────────
const api = axios.create({
  baseURL: API_BASE,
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
  baseURL: API_BASE,
  withCredentials: true,
});

let refreshing = null; // shared promise so concurrent requests wait for one refresh

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    // Surface backend { error: { message } } consistently for UI error handlers
    if (err.response?.data?.error?.message && !err.response.data.message) {
      err.response.data.message = err.response.data.error.message;
    }

    const original = err.config;
    const isAuthRoute = original?.url?.includes('/api/auth/');

    if (err.response?.status === 401 && !original?._retry && !isAuthRoute) {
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
        const path = window.location.pathname;
        if (path !== '/login' && path !== '/signup' && !path.startsWith('/status/')) {
          window.location.href = '/login';
        }
        return Promise.reject(err);
      }
    }
    return Promise.reject(err);
  }
);

export default api;
