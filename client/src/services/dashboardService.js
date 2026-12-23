import { apiClient } from './apiClient.js';

export async function getDashboardRequest(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
  const response = await apiClient.get('/dashboard', { params: cleanParams });
  return response.data?.data || null;
}

export async function listRecentChecksRequest(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  );
  const response = await apiClient.get('/checks', { params: cleanParams });
  return response.data?.data || { checks: [], pagination: null };
}
