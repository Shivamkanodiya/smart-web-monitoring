import axios from 'axios';

/** Separate axios instance — no auth, no interceptor loop. */
const publicAxios = axios.create({
  baseURL: (import.meta.env.VITE_API_URL || '').replace(/\/+$/, ''),
});

export const publicApi = {
  getStatus: (slug) => publicAxios.get(`/api/public/status/${slug}`).then((r) => r.data),
};
