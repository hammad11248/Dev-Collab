import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'authenticated' | 'unauthenticated'

  const refreshSession = useCallback(async () => {
    setStatus('loading');
    try {
      const response = await authService.getMe();
      setUser(response.data.user);
      setStatus('authenticated');
      return response.data.user;
    } catch {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (credentials) => {
    const response = await authService.login(credentials);
    setUser(response.data.user);
    setStatus('authenticated');
    return response;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await authService.register(payload);
    setUser(response.data.user);
    setStatus('authenticated');
    return response;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const changePassword = useCallback(async (payload) => {
    const response = await authService.changePassword(payload);
    if (response.data?.user) {
      setUser(response.data.user);
    }
    return response;
  }, []);

  const deleteAccount = useCallback(async (username) => {
    const response = await authService.deleteAccount({ username });
    setUser(null);
    setStatus('unauthenticated');
    return response;
  }, []);

  const updateAuthUser = useCallback((nextUser) => {
    if (nextUser) {
      setUser(nextUser);
      setStatus('authenticated');
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      isLoading: status === 'loading',
      isAuthenticated: status === 'authenticated' && Boolean(user),
      isAdmin: status === 'authenticated' && user?.role === 'admin',
      refreshSession,
      updateAuthUser,
      login,
      register,
      logout,
      changePassword,
      deleteAccount,
    }),
    [
      user,
      status,
      refreshSession,
      updateAuthUser,
      login,
      register,
      logout,
      changePassword,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
