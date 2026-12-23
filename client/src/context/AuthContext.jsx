import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clearAuthTokens, setAuthFailureHandler } from '../services/apiClient.js';
import {
  getCurrentUserRequest,
  loginRequest,
  logoutRequest,
  registerRequest
} from '../services/authService.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children, initialUser = undefined, skipInitialFetch = false }) {
  const [user, setUser] = useState(initialUser ?? null);
  const [isLoading, setIsLoading] = useState(initialUser === undefined && !skipInitialFetch);
  const initStartedRef = useRef(false);

  useEffect(() => {
    setAuthFailureHandler(() => {
      setUser(null);
    });
    return () => setAuthFailureHandler(null);
  }, []);

  const refreshUser = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUser = await getCurrentUserRequest();
      setUser(currentUser);
      return currentUser;
    } catch {
      clearAuthTokens();
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialUser !== undefined || skipInitialFetch || initStartedRef.current) {
      return;
    }
    initStartedRef.current = true;
    void refreshUser();
  }, [initialUser, skipInitialFetch, refreshUser]);

  const login = useCallback(async (credentials) => {
    const data = await loginRequest(credentials);
    setUser(data.user || null);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await registerRequest(payload);
    setUser(data.user || null);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      clearAuthTokens();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshUser
    }),
    [user, isLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
