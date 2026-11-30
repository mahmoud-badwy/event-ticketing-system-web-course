import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { createApi } from './api.js';
const Context = createContext(null);
export const useAuth = () => useContext(Context);
export function AuthProvider({ role, baseUrl, children }) {
  const key = `ticketing:${role}:token`;
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState('');
  const api = useMemo(() => createApi(baseUrl, () => sessionStorage.getItem(key)), [baseUrl, key]);
  const logout = useCallback(() => { sessionStorage.removeItem(key); setUser(null); setStartupError(''); }, [key]);
  useEffect(() => {
    let active = true;
    const token = sessionStorage.getItem(key);
    if (!token) { setLoading(false); return; }
    api(`/auth/${role}/access`, { token }).then(data => { if (active) setUser(data.user); }).catch(error => {
      if (!active) return;
      if ([401, 403].includes(error.status)) sessionStorage.removeItem(key);
      else setStartupError('Could not restore session. Refresh to retry.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, key, role]);
  async function authenticate(mode, fields) {
    const data = await api(`/auth/${role}/${mode}`, { method: 'POST', body: fields, token: null });
    if (data.user.role !== role) throw new Error('Wrong portal');
    sessionStorage.setItem(key, data.token); setUser(data.user); setStartupError('');
  }
  const request = useCallback(async (path, options) => {
    try { return await api(path, options); } catch (error) { if (error.status === 401) logout(); throw error; }
  }, [api, logout]);
  return <Context.Provider value={{ user, loading, startupError, authenticate, logout, request, role }}>{children}</Context.Provider>;
}
