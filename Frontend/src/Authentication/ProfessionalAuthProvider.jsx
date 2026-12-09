import { useCallback, useEffect, useState } from 'react';
import { ProfessionalAuthContext } from './professionalAuthContext';
import {
  clearProfessionalSession,
  PROFESSIONAL_SESSION_EXPIRED_EVENT,
  readProfessionalSession,
  saveProfessionalSession,
} from '../lib/professionalSession';

export function ProfessionalAuthProvider({ children }) {
  const [session, setSession] = useState(readProfessionalSession);

  const logout = useCallback(() => {
    clearProfessionalSession();
    setSession(null);
  }, []);

  const login = useCallback((data) => {
    if (
      typeof data?.token !== 'string'
      || !data.token
      || data.user?.role !== 'professional'
    ) {
      throw new Error('Esta área está disponível somente para profissionais.');
    }
    const professionalSession = { token: data.token, user: data.user };
    saveProfessionalSession(professionalSession);
    setSession(professionalSession);
  }, []);

  useEffect(() => {
    window.addEventListener(PROFESSIONAL_SESSION_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(PROFESSIONAL_SESSION_EXPIRED_EVENT, logout);
  }, [logout]);

  return (
    <ProfessionalAuthContext.Provider value={{ session, login, logout }}>
      {children}
    </ProfessionalAuthContext.Provider>
  );
}
