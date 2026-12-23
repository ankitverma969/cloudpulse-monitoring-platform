import { apiClient } from './apiClient.js';

export async function listMonitorsRequest(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
  const response = await apiClient.get('/monitors', { params: cleanParams });
  return response.data?.data || { monitors: [], pagination: null };
}

export async function getMonitorRequest(id) {
  const response = await apiClient.get(`/monitors/${id}`);
  return response.data?.data?.monitor || null;
}

export async function createMonitorRequest(payload) {
  const response = await apiClient.post('/monitors', payload);
  return response.data?.data || { monitor: null, immediateCheck: null };
}

export async function updateMonitorRequest(id, payload) {
  const response = await apiClient.patch(`/monitors/${id}`, payload);
  return response.data?.data?.monitor || null;
}

export async function pauseMonitorRequest(id) {
  const response = await apiClient.patch(`/monitors/${id}/pause`);
  return response.data?.data?.monitor || null;
}

export async function resumeMonitorRequest(id) {
  const response = await apiClient.patch(`/monitors/${id}/resume`);
  return response.data?.data?.monitor || null;
}

export async function deleteMonitorRequest(id) {
  const response = await apiClient.delete(`/monitors/${id}`);
  return response.data?.data || { id };
}

export async function listMonitorChecksRequest(id, params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
  const response = await apiClient.get(`/monitors/${id}/checks`, { params: cleanParams });
  return response.data?.data || { checks: [], pagination: null, retention: null };
}
