export const APP_INFO = {
  title: 'AI-Powered Multilingual Farmer-to-Consumer Marketplace',
  shortTitle: 'Farmer Marketplace',
  phase: 'Phase 8 — Multilingual AI Translation',
  tagline:
    'Connecting farmers directly with consumers through a transparent, multilingual agricultural marketplace.',
};

export const STATUS = {
  CHECKING: 'checking',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
};

export const ROLES = {
  FARMER: 'FARMER',
  CONSUMER: 'CONSUMER',
};

export const ROLE_DASHBOARD_PATHS = {
  [ROLES.FARMER]: '/farmer/dashboard',
  [ROLES.CONSUMER]: '/consumer/dashboard',
};

export const ROLE_PROFILE_PATHS = {
  [ROLES.FARMER]: '/farmer/profile',
  [ROLES.CONSUMER]: '/consumer/profile',
};

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(
  /\/+$/,
  ''
);

export const DISPLAY_API_BASE_URL =
  API_BASE_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173');

export function getDashboardPathForRole(role) {
  return ROLE_DASHBOARD_PATHS[role] || '/';
}

export function getProfilePathForRole(role) {
  return ROLE_PROFILE_PATHS[role] || '/';
}
