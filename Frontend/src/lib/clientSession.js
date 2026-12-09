const STORAGE_KEY = 'hairspace.client-session';

export const CLIENT_SESSION_EXPIRED_EVENT = 'hairspace:client-session-expired';

export function readClientSession() {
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
    || session.user?.role !== 'client'
  ) {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
  return session;
}

export function saveClientSession(session) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearClientSession() {
  window.localStorage.removeItem(STORAGE_KEY);
}
