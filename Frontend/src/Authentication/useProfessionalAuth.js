import { useContext } from 'react';
import { ProfessionalAuthContext } from './professionalAuthContext';

export function useProfessionalAuth() {
  const context = useContext(ProfessionalAuthContext);
  if (!context) {
    throw new Error('useProfessionalAuth deve ser usado dentro de ProfessionalAuthProvider.');
  }
  return context;
}
