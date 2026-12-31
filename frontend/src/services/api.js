import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';

// Keep short-lived access token strictly in JS memory (never localStorage/sessionStorage).
let accessTokenMemory = null;
let csrfTokenMemory = null;
let onSessionExpiredCallback = null;
let refreshPromise = null;

const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const SKIP_REFRESH_PATHS = [
  '/api/auth/login/',
  '/api/auth/register/',
  '/api/auth/token/refresh/',
  '/api/auth/logout/',
  '/api/auth/csrf/',
  '/api/auth/password-reset/',
  '/api/health/',
];

export function setAccessToken(token) {
  accessTokenMemory = token || null;
}

export function getAccessToken() {
  return accessTokenMemory;
}

export function setCsrfToken(token) {
  csrfTokenMemory = token || null;
}

export function setSessionExpiredHandler(handler) {
  onSessionExpiredCallback = handler;
}

function readCookie(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function getEffectiveCsrfToken() {
  return readCookie('csrftoken') || csrfTokenMemory || null;
}

function shouldSkipRefresh(url = '') {
  return SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

// Shared Axios instance configured with credentials for HttpOnly refresh & CSRF cookies
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Single-flight refresh helper prevents concurrent 401s from racing rotated refresh tokens
export async function performTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/api/auth/token/refresh/')
      .then((response) => {
        const nextToken = response.data?.access || null;
        setAccessToken(nextToken);
        return response.data;
      })
      .catch((error) => {
        setAccessToken(null);
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const SKIP_AUTH_HEADER_PATHS = [
  '/api/auth/login/',
  '/api/auth/register/',
  '/api/auth/token/refresh/',
  '/api/auth/logout/',
  '/api/auth/csrf/',
  '/api/auth/password-reset/',
  '/api/health/',
];

function shouldSkipAuthHeader(url = '') {
  return SKIP_AUTH_HEADER_PATHS.some((path) => url.includes(path));
}

// Request interceptor: attach in-memory Bearer token and CSRF token for unsafe methods
api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token && !config.headers.Authorization && !shouldSkipAuthHeader(config.url)) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const method = (config.method || 'get').toLowerCase();
    if (UNSAFE_METHODS.has(method)) {
      const csrfToken = getEffectiveCsrfToken();
      if (csrfToken) {
        config.headers['X-CSRFToken'] = csrfToken;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: refresh expired access token once, then retry the original request
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (
      status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      shouldSkipRefresh(originalRequest.url)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const data = await performTokenRefresh();
      if (!data?.access) {
        throw new Error('Missing refreshed access token');
      }
      originalRequest.headers.Authorization = `Bearer ${data.access}`;
      return api(originalRequest);
    } catch (refreshError) {
      setAccessToken(null);
      if (typeof onSessionExpiredCallback === 'function') {
        onSessionExpiredCallback();
      }
      return Promise.reject(refreshError);
    }
  }
);

export default api;
