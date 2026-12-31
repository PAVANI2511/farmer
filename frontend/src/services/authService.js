import api, { performTokenRefresh, setCsrfToken } from './api';

/**
 * Ensures the browser has a CSRF cookie before cookie-authenticated POST calls.
 */
export async function fetchCsrfToken() {
  const response = await api.get('/api/auth/csrf/');
  if (response.data?.csrfToken) {
    setCsrfToken(response.data.csrfToken);
  }
  return response.data;
}

export async function registerUser(payload) {
  const response = await api.post('/api/auth/register/', payload);
  return response.data;
}

export async function loginUser(payload) {
  const response = await api.post('/api/auth/login/', payload);
  return response.data;
}

export async function refreshAccessToken() {
  return performTokenRefresh();
}

export async function logoutUser() {
  const response = await api.post('/api/auth/logout/');
  return response.data;
}

export async function fetchCurrentUser() {
  const response = await api.get('/api/auth/me/');
  return response.data;
}

export async function verifyFarmerAccess() {
  const response = await api.get('/api/auth/farmer/status/');
  return response.data;
}

export async function verifyConsumerAccess() {
  const response = await api.get('/api/auth/consumer/status/');
  return response.data;
}

export async function requestPasswordReset(email) {
  const response = await api.post('/api/auth/password-reset/request/', { email });
  return response.data;
}

export async function validatePasswordResetToken(uid, token) {
  const response = await api.get('/api/auth/password-reset/validate/', {
    params: { uid, token },
  });
  return response.data;
}

export async function confirmPasswordReset(payload) {
  const response = await api.post('/api/auth/password-reset/confirm/', payload);
  return response.data;
}

/**
 * Extracts user-friendly field errors and a summary message from a DRF error response.
 */
export function parseApiErrors(error) {
  if (!error?.response) {
    return {
      general:
        'Unable to reach the server. Please check that the backend is running and try again.',
      fields: {},
    };
  }

  const data = error.response.data;
  const fields = {};
  let general = '';

  if (typeof data === 'string') {
    general = data;
  } else if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') {
      general = data.detail;
    } else if (typeof data.message === 'string') {
      general = data.message;
    }

    if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
      general = data.non_field_errors[0];
    }

    Object.entries(data).forEach(([key, value]) => {
      if (['detail', 'message', 'non_field_errors'].includes(key)) return;
      if (Array.isArray(value) && value.length > 0) {
        fields[key] = String(value[0]);
      } else if (typeof value === 'string') {
        fields[key] = value;
      }
    });
  }

  if (!general && Object.keys(fields).length > 0) {
    general = 'Please review the highlighted fields and try again.';
  } else if (!general) {
    general = `Request failed (HTTP ${error.response.status}). Please try again.`;
  }

  return { general, fields };
}
