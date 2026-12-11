import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';
import { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('stockflow_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('stockflow_token')));
  const [sessionExpired, setSessionExpired] = useState(false);

  const clearSession = useCallback((expired = false) => {
    localStorage.removeItem('stockflow_token');
    localStorage.removeItem('stockflow_user');
    setUser(null);
    if (expired) {
      setSessionExpired(true);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => clearSession(true));
  }, [clearSession]);

  useEffect(() => {
    const token = localStorage.getItem('stockflow_token');
    if (!token) {
      setLoading(false);
      return;
    }

    authService
      .getMe()
      .then((profile) => {
        setUser(profile);
        localStorage.setItem('stockflow_user', JSON.stringify(profile));
      })
      .catch(() => {
        clearSession(false);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [clearSession]);

  const login = async (username, password) => {
    setSessionExpired(false);
    const data = await authService.login({ username, password });
    localStorage.setItem('stockflow_token', data.token);
    localStorage.setItem('stockflow_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('stockflow_token')) {
        await authService.logout();
      }
    } catch {
      // Token may already be expired; proceed with local cleanup
    } finally {
      clearSession(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionExpired,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === 'ADMIN',
        login,
        logout,
        clearSessionExpired: () => setSessionExpired(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

