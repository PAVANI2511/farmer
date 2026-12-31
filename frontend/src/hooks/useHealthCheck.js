import { useCallback, useEffect, useState } from 'react';
import { checkSystemHealth } from '../services/healthService';
import { STATUS } from '../utils/constants';

const initialState = {
  backendStatus: STATUS.CHECKING,
  databaseStatus: STATUS.CHECKING,
  message: 'Checking backend and database connectivity...',
  error: null,
  statusCode: null,
  lastChecked: null,
  loading: true,
};

/**
 * Custom hook that fetches system health on mount and exposes a retry callback.
 */
export function useHealthCheck() {
  const [health, setHealth] = useState(initialState);

  const runCheck = useCallback(async () => {
    setHealth((prev) => ({
      ...prev,
      backendStatus: STATUS.CHECKING,
      databaseStatus: STATUS.CHECKING,
      loading: true,
      error: null,
    }));

    const result = await checkSystemHealth();

    setHealth({
      backendStatus: result.backendConnected
        ? STATUS.CONNECTED
        : STATUS.DISCONNECTED,
      databaseStatus: result.databaseConnected
        ? STATUS.CONNECTED
        : STATUS.DISCONNECTED,
      message: result.message,
      error: result.error,
      statusCode: result.statusCode,
      lastChecked: new Date(),
      loading: false,
    });
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  return { ...health, refresh: runCheck };
}
