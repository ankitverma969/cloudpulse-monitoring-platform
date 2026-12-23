import { apiClient, clearAuthTokens, setAccessToken, setCsrfToken } from './apiClient.js';

function persistSessionTokens(data) {
  if (data?.accessToken) {
    setAccessToken(data.accessToken);
  }
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }
}

export async function loginRequest(credentials) {
  const response = await apiClient.post('/auth/login', credentials);
  const data = response.data?.data || {};
  persistSessionTokens(data);
  return data;
}

export async function registerRequest(payload) {
  const response = await apiClient.post('/auth/register', payload);
  const data = response.data?.data || {};
  persistSessionTokens(data);
  return data;
}

export async function logoutRequest() {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    clearAuthTokens();
  }
}

export async function getCurrentUserRequest() {
  const response = await apiClient.get('/auth/me');
  return response.data?.data?.user || null;
}
