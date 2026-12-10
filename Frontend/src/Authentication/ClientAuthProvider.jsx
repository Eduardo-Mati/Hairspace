import { useCallback, useEffect, useState } from 'react';
import { ClientAuthContext } from './clientAuthContext';
import {
  CLIENT_SESSION_EXPIRED_EVENT,
  clearClientSession,
  readClientSession,
  saveClientSession,
} from '../lib/clientSession';

export function ClientAuthProvider({ children }) {
  const [session, setSession] = useState(readClientSession);

  const logout = useCallback(() => {
    clearClientSession();
    setSession(null);
  }, []);

  const login = useCallback((data) => {
    if (typeof data?.token !== 'string' || !data.token || data.user?.role !== 'client') {
      throw new Error('Esta área está disponível somente para clientes.');
    }
    const clientSession = { token: data.token, user: data.user };
    saveClientSession(clientSession);
    setSession(clientSession);
  }, []);

  const updateUser = useCallback((user) => {
    setSession((current) => {
      if (!current || user?.id !== current.user.id || user?.role !== 'client') return current;
      const updated = { ...current, user };
      saveClientSession(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    window.addEventListener(CLIENT_SESSION_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(CLIENT_SESSION_EXPIRED_EVENT, logout);
  }, [logout]);

  return (
    <ClientAuthContext.Provider value={{ session, login, logout, updateUser }}>
      {children}
    </ClientAuthContext.Provider>
  );
}
