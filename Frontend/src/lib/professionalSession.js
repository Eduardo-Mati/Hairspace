const STORAGE_KEY = 'hairspace.professional-session';
export const PROFESSIONAL_SESSION_EXPIRED_EVENT = 'hairspace:professional-session-expired';

export function readProfessionalSession() {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  let session;
  try {
    session = JSON.parse(stored);
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
  if (
    typeof session?.token !== 'string'
    || !session.token
    || session.user?.role !== 'professional'
  ) {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return session;
}

export function saveProfessionalSession(session) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearProfessionalSession() {
  window.localStorage.removeItem(STORAGE_KEY);
}
