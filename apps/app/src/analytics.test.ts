import type { Consents, Profile } from '@fina/api-client';
import { describe, expect, test, vi } from 'vitest';
import { createTrack, onboardingEvents, signupEvents, type AnalyticsEvent } from './analytics';

const DECIDED = '2026-12-28T00:00:00.000Z';

const consents = (analytics: boolean, { decided = true, complete = true } = {}): Consents => ({
  complete,
  items: (['terms', 'analytics'] as const).map((purpose) => ({
    purpose,
    required: purpose === 'terms',
    version: `${purpose}-1`,
    title: '',
    summary: '',
    statement: '',
    body: '',
    granted: purpose === 'terms' ? complete : analytics,
    decidedAt: decided ? DECIDED : null,
  })),
  grievance: { name: '', email: '', responseDays: 30 },
});

const profile = (step: Profile['step']) => ({ step }) as Profile;
const done: AnalyticsEvent[] = [{ name: 'onboarding_completed' }];

function setup(key: string | undefined = 'phc_test') {
  const send = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}')));
  return { send, track: createTrack({ key, host: 'https://posthog.test', fetch: send }) };
}

describe('track', () => {
  test('sends nothing without agreement to analytics', () => {
    const { send, track } = setup();
    track('user-1', consents(false), done);
    track('user-1', undefined, done);
    track(undefined, consents(true), done);
    expect(send).not.toHaveBeenCalled();
  });

  test('stops as soon as agreement is withdrawn', () => {
    const { send, track } = setup();
    track('user-1', consents(true), done);
    track('user-1', consents(false), done);
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('sends nothing without a project token or without events', () => {
    const none = setup('');
    none.track('user-1', consents(true), done);
    expect(none.send).not.toHaveBeenCalled();
    const { send, track } = setup();
    track('user-1', consents(true), []);
    expect(send).not.toHaveBeenCalled();
  });

  test('sends the event name, step number and account id, and nothing else', () => {
    const { send, track } = setup();
    track('user-1', consents(true), [{ name: 'onboarding_step_completed', step: 2 }]);
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe('https://posthog.test/i/v1/analytics/events');
    expect(init?.credentials).toBe('omit');
    const uuid = expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    ) as string;
    const time = expect.any(String) as string;
    expect(JSON.parse(init?.body as string)).toEqual({
      created_at: time,
      batch: [
        {
          event: 'onboarding_step_completed',
          uuid,
          distinct_id: 'user-1',
          timestamp: time,
          properties: { step: 2, $geoip_disable: true },
        },
      ],
    });
  });

  test('a failed request is dropped quietly', async () => {
    const send = vi.fn<typeof fetch>(() => Promise.reject(new Error('blocked')));
    createTrack({ key: 'phc_test', host: '', fetch: send })('user-1', consents(true), done);
    await new Promise((resolve) => setTimeout(resolve));
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('signupEvents', () => {
  test('reports the first agreement only', () => {
    const fresh = consents(false, { decided: false, complete: false });
    expect(signupEvents(fresh, consents(true))).toEqual([{ name: 'signup_completed' }]);
    // Asked again because one text changed.
    expect(signupEvents(consents(true, { complete: false }), consents(true))).toEqual([]);
    expect(signupEvents(undefined, consents(true))).toEqual([]);
  });
});

describe('onboardingEvents', () => {
  test('reports a step when it moves onboarding forward', () => {
    expect(onboardingEvents(profile('income'), profile('household'))).toEqual([
      { name: 'onboarding_step_completed', step: 2 },
    ]);
  });

  test('the last step also completes onboarding', () => {
    expect(onboardingEvents(profile('tax'), profile('done'))).toEqual([
      { name: 'onboarding_step_completed', step: 7 },
      { name: 'onboarding_completed' },
    ]);
  });

  test('changing an earlier answer reports nothing', () => {
    expect(onboardingEvents(profile('risk'), profile('risk'))).toEqual([]);
    expect(onboardingEvents(profile('done'), profile('done'))).toEqual([]);
  });
});
