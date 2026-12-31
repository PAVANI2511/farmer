import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { setAccessToken, setSessionExpiredHandler } from '../services/api';
import {
  fetchCsrfToken,
  loginUser,
  logoutUser,
  refreshAccessToken,
  registerUser,
} from '../services/authService';
import { getDashboardPathForRole } from '../utils/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState(null);
  const initializedRef = useRef(false);
  const isMountedRef = useRef(true);
  const hydrateDoneRef = useRef(false);

  const clearSession = useCallback((message = null) => {
    setAccessToken(null);
    setUser(null);
    if (message) {
      setSessionMessage(message);
    }
  }, []);

  // Register handler for expired sessions triggered by the Axios response interceptor
  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearSession('Your session has expired. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [clearSession]);

  // Hydrate CSRF cookie & existing HttpOnly refresh session once on app mount.
  // Uses isMountedRef so React 19 StrictMode double-mounts still clear loading state.
  useEffect(() => {
    isMountedRef.current = true;

    if (hydrateDoneRef.current) {
      setLoading(false);
      return () => {
        isMountedRef.current = false;
      };
    }

    if (initializedRef.current) {
      return () => {
        isMountedRef.current = false;
      };
    }

    initializedRef.current = true;

    async function hydrateAuth() {
      try {
        await fetchCsrfToken();
        const data = await refreshAccessToken();
        if (isMountedRef.current && data?.access && data?.user) {
          setAccessToken(data.access);
          setUser(data.user);
        }
      } catch {
        // Expected when the visitor is not yet signed in
        if (isMountedRef.current) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        hydrateDoneRef.current = true;
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    }

    hydrateAuth();

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    setSessionMessage(null);
    const data = await loginUser(credentials);
    setAccessToken(data.access);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    setSessionMessage(null);
    const data = await registerUser(payload);
    setAccessToken(data.access);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Even if network/CSRF fails during logout, clear local in-memory auth state
    } finally {
      clearSession(null);
    }
  }, [clearSession]);

  const dismissSessionMessage = useCallback(() => {
    setSessionMessage(null);
  }, []);

  const updateUserSummary = useCallback((partialUser) => {
    setUser((prev) => (prev ? { ...prev, ...partialUser } : prev));
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      loading,
      sessionMessage,
      dismissSessionMessage,
      updateUserSummary,
      login,
      register,
      logout,
      getDashboardPath: () => getDashboardPathForRole(user?.role),
    }),
    [
      user,
      loading,
      sessionMessage,
      dismissSessionMessage,
      updateUserSummary,
      login,
      register,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
