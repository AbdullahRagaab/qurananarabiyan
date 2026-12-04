import { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken } from './api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await api('/api/auth/me');
        setUser(data.user);
      } catch (e) {
        // Only a real "not logged in" answer clears the login; being offline keeps it.
        if (e.status === 401) setToken(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function login(email, password) {
    const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token);
    setUser(data.user);
  }

  async function register(form) {
    const data = await api('/api/auth/register', { method: 'POST', body: form });
    return data;
  }

  function logout() {
    setToken(null);
    setUser(null);
  }

  return <AuthCtx.Provider value={{ user, loading, login, register, logout }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}
