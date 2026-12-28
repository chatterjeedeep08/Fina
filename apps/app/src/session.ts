/** Which part of the app to show, from what the session request says so far. */
export type SessionView = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

export interface SessionState {
  hasSession: boolean;
  isPending: boolean;
  failed: boolean;
}

/**
 * `previous` matters because the session is asked for again whenever the app
 * regains focus. Someone who left to read their code must come back to the
 * same screen, not to a spinner that has thrown away what they typed.
 */
export function nextSessionView(previous: SessionView, state: SessionState): SessionView {
  if (state.hasSession) return 'signedIn';
  if (state.isPending) return previous === 'unreachable' ? 'loading' : previous;
  // An unreachable API says nothing about being signed out.
  if (state.failed) return previous === 'signedOut' ? 'signedOut' : 'unreachable';
  return 'signedOut';
}
