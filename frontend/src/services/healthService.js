import api from './api';

/**
 * Calls the Django health endpoint to verify backend and database connectivity.
 * Note: Returns response data even on HTTP 503 because Django reports
 * "database": "disconnected" while the API itself is still running.
 */
export async function checkSystemHealth() {
  try {
    const response = await api.get('/api/health/');
    return {
      backendConnected: true,
      databaseConnected: response.data?.database === 'connected',
      message: response.data?.message || 'Farmer Marketplace API is running',
      statusCode: response.status,
      raw: response.data,
      error: null,
    };
  } catch (error) {
    // Server responded (e.g., 503 Service Unavailable when PostgreSQL is offline)
    if (error.response) {
      const data = error.response.data || {};
      return {
        backendConnected: true,
        databaseConnected: data.database === 'connected',
        message:
          data.message ||
          `API responded with HTTP ${error.response.status}`,
        statusCode: error.response.status,
        raw: data,
        error:
          data.database === 'disconnected'
            ? 'PostgreSQL database is currently disconnected.'
            : `Unexpected API response (HTTP ${error.response.status}).`,
      };
    }

    // Network / CORS / server-down error
    return {
      backendConnected: false,
      databaseConnected: false,
      message: 'Unable to reach the Django backend API.',
      statusCode: null,
      raw: null,
      error:
        error.code === 'ECONNABORTED'
          ? 'Request timed out while contacting the backend server.'
          : 'Could not connect to the backend server. Ensure Django is running and CORS is configured.',
    };
  }
}
