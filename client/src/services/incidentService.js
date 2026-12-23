import { apiClient } from './apiClient.js';

export async function listIncidentsRequest(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
  const response = await apiClient.get('/incidents', { params: cleanParams });
  return response.data?.data || { incidents: [], pagination: null };
}

export async function getIncidentRequest(id) {
  const response = await apiClient.get(`/incidents/${id}`);
  return response.data?.data?.incident || null;
}
