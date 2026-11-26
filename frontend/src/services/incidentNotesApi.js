import api from './api';

export const incidentNotesApi = {
  list:   (incidentId)          => api.get(`/api/incidents/${incidentId}/notes`).then((r) => r.data),
  create: (incidentId, body)    => api.post(`/api/incidents/${incidentId}/notes`, { body }).then((r) => r.data),
  remove: (incidentId, noteId)  => api.delete(`/api/incidents/${incidentId}/notes/${noteId}`).then((r) => r.data),
};
