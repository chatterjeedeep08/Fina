import { describe, expect, test } from 'vitest';
import { nextSessionView, type SessionState, type SessionView } from './session';

const pending: SessionState = { hasSession: false, isPending: true, failed: false };
const none: SessionState = { hasSession: false, isPending: false, failed: false };
const failed: SessionState = { hasSession: false, isPending: false, failed: true };
const signedIn: SessionState = { hasSession: true, isPending: false, failed: false };

const run = (...states: SessionState[]) =>
  states.reduce<SessionView>((view, state) => nextSessionView(view, state), 'loading');

describe('nextSessionView', () => {
  test('waits for the first answer', () => {
    expect(run(pending)).toBe('loading');
    expect(run(pending, none)).toBe('signedOut');
    expect(run(pending, signedIn)).toBe('signedIn');
  });

  test('keeps the sign-in screen while the session is checked again', () => {
    expect(run(pending, none, pending)).toBe('signedOut');
    expect(run(pending, none, pending, failed)).toBe('signedOut');
  });

  test('an unreachable API is not the same as being signed out', () => {
    expect(run(pending, failed)).toBe('unreachable');
    expect(run(pending, failed, pending)).toBe('loading');
    expect(run(pending, failed, pending, none)).toBe('signedOut');
  });

  test('a saved session opens the app before the API answers', () => {
    expect(run({ hasSession: true, isPending: true, failed: false })).toBe('signedIn');
    expect(run({ hasSession: true, isPending: false, failed: true })).toBe('signedIn');
  });

  test('a session that ends goes to sign-in', () => {
    expect(run(pending, signedIn, none)).toBe('signedOut');
  });
});
