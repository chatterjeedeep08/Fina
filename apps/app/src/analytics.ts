import type { Consents, Profile } from '@fina/api-client';
import { stepNumber } from './onboarding';

/** Everything Fina reports. Never add amounts, merchants or anything a person types. */
export type AnalyticsEvent =
  | { name: 'signup_completed' }
  | { name: 'onboarding_step_completed'; step: number }
  | { name: 'onboarding_completed' };

export type Track = (
  userId: string | undefined,
  consents: Consents | undefined,
  events: AnalyticsEvent[],
) => void;

interface Options {
  /** PostHog project token. Without one, nothing is sent. */
  key: string | undefined;
  host: string;
  fetch: typeof fetch;
}

/**
 * Sends events to PostHog's capture API for people who agreed to analytics.
 *
 * PostHog's own SDKs are not used: they contact PostHog and collect device
 * details as soon as they start, and send what is queued when shut down. Here
 * the choice is read again for every event and nothing is queued or stored, so
 * there is nothing left to stop once someone withdraws.
 */
export function createTrack({ key, host, fetch }: Options): Track {
  return (userId, consents, events) => {
    if (!key || userId === undefined || events.length === 0) return;
    if (!allowsAnalytics(consents)) return;

    const now = new Date().toISOString();
    // A lost event is acceptable; an error in someone's way is not.
    fetch(`${host}/i/v1/analytics/events`, {
      method: 'POST',
      // The session cookie is for Fina's API only.
      credentials: 'omit',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'PostHog-Sdk-Info': 'fina/1',
        'PostHog-Request-Id': randomId(),
        'PostHog-Attempt': '1',
        'PostHog-Request-Timestamp': now,
      },
      body: JSON.stringify({
        created_at: now,
        batch: events.map(({ name, ...properties }) => ({
          event: name,
          uuid: randomId(),
          distinct_id: userId,
          timestamp: now,
          // Without this PostHog works out a location from the IP address.
          properties: { ...properties, $geoip_disable: true },
        })),
      }),
    }).catch(() => undefined);
  };
}

/** Whether the person agrees to analytics in its current wording. */
export function allowsAnalytics(consents: Consents | undefined): boolean {
  return consents?.items.some((i) => i.purpose === 'analytics' && i.granted) ?? false;
}

/**
 * What agreeing on the consent screen reports. People also see that screen when
 * a text changes, and then they have already decided about the other items.
 */
export function signupEvents(before: Consents | undefined, after: Consents): AnalyticsEvent[] {
  const isNew = before?.items.every((i) => i.decidedAt === null) ?? false;
  return isNew && after.complete ? [{ name: 'signup_completed' }] : [];
}

/** What saving an answer reports: nothing unless it moved onboarding forward. */
export function onboardingEvents(before: Profile | undefined, after: Profile): AnalyticsEvent[] {
  if (!before || before.step === 'done' || before.step === after.step) return [];
  const events: AnalyticsEvent[] = [
    { name: 'onboarding_step_completed', step: stepNumber(before.step) },
  ];
  if (after.step === 'done') events.push({ name: 'onboarding_completed' });
  return events;
}

/** A version 4 UUID. Only has to be unique; Hermes has no crypto.randomUUID. */
function randomId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}
