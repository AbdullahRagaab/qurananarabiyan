import { createContext, useContext, useEffect, useState } from 'react';
import { api, getCachedUser, getToken, setCachedUser, setToken } from './api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // true when the server could not be reached at all (not "not logged in")
  const [authError, setAuthError] = useState(false);

  async function refresh() {
    setLoading(true);
    setAuthError(false);
    try {
      const data = await api('/api/auth/me');
      setUser(data.user);
      setCachedUser(data.user);
    } catch (e) {
      if (e.status === 401) {
        setToken(null);
        setCachedUser(null);
        setUser(null);
      } else {
        // Offline or server down: keep the last known account instead of logging out.
        const cached = getCachedUser();
        if (cached) setUser(cached);
        else setAuthError(true);
      }
    } finally {
      setLoading(false);
    }
  }

  // A 401 mid-session (expired token) clears the account so the app can send the user to
  // the login screen with an explanation instead of leaving a half-dead page open.
  useEffect(() => {
    const onExpired = () => {
      setToken(null);
      setCachedUser(null);
      setUser(null);
    };
    window.addEventListener('qa:session-expired', onExpired);
    return () => window.removeEventListener('qa:session-expired', onExpired);
  }, []);

  // Signing out in another tab (or a password change there) removes the stored token for the
  // whole browser. Without this the other tabs keep the account in memory and go on drawing the
  // old screen while every request leaves without a token and comes back 401.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'qa_token' && !e.newValue) {
        setCachedUser(null);
        setUser(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(email, password) {
    const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token);
    setCachedUser(data.user);
    setUser(data.user);
  }

  async function register(form) {
    const data = await api('/api/auth/register', { method: 'POST', body: form });
    return data;
  }

  function logout() {
    // The server bumps the token version, so this token stops working everywhere.
    api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setCachedUser(null);
    setUser(null);
  }

  return (
    <AuthCtx.Provider value={{ user, loading, authError, refresh, login, register, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  return useContext(AuthCtx);
}
