import { useContext } from 'react';
import { ClientAuthContext } from './clientAuthContext';

export function useClientAuth() {
  const context = useContext(ClientAuthContext);
  if (!context) {
    throw new Error('useClientAuth deve ser usado dentro de ClientAuthProvider.');
  }
  return context;
}
