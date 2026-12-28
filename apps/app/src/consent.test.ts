import type { ConsentItem, Consents } from '@fina/api-client';
import { describe, expect, test } from 'vitest';
import {
  appView,
  consentErrorText,
  itemsToAsk,
  legalBlocks,
  missingItems,
  signupDecisions,
} from './consent';

const item = (over: Partial<ConsentItem>): ConsentItem => ({
  purpose: 'terms',
  required: true,
  version: 'terms-1',
  title: '',
  summary: '',
  statement: '',
  body: '',
  granted: false,
  decidedAt: null,
  ...over,
});
const terms = item({});
const age = item({ purpose: 'age_18_plus', version: 'age-1' });
const analytics = item({ purpose: 'analytics', version: 'analytics-1', required: false });
const consents = (complete: boolean, items: ConsentItem[] = []): Consents => ({
  complete,
  items,
  grievance: { name: '', email: '', responseDays: 30 },
});

describe('appView', () => {
  const idle = { data: undefined, isError: false, isFetching: false };

  test('the session comes first', () => {
    expect(appView('signedOut', { ...idle, data: consents(true) })).toBe('signedOut');
    expect(appView('loading', idle)).toBe('loading');
  });

  test('the app opens only once consent is known to be complete', () => {
    expect(appView('signedIn', { ...idle, isFetching: true })).toBe('loading');
    expect(appView('signedIn', { ...idle, isError: true })).toBe('unreachable');
    expect(appView('signedIn', { ...idle, isError: true, isFetching: true })).toBe('loading');
    expect(appView('signedIn', { ...idle, data: consents(false) })).toBe('consent');
    expect(appView('signedIn', { ...idle, data: consents(true) })).toBe('app');
  });

  test('a failed refresh does not close an open app', () => {
    expect(appView('signedIn', { ...idle, data: consents(true), isError: true })).toBe('app');
  });
});

test('itemsToAsk leaves out what is already settled', () => {
  const at = '2026-12-28T00:00:00.000Z';
  expect(itemsToAsk(consents(false, [terms, age, analytics]))).toHaveLength(3);
  const settled = [
    { ...terms, granted: true, decidedAt: at },
    age,
    // Declined, which is an answer.
    { ...analytics, decidedAt: at },
  ];
  expect(itemsToAsk(consents(false, settled))).toEqual([age]);
});

test('unticked optional items are sent as a no', () => {
  const items = [terms, age, analytics];
  expect(missingItems(items, new Set(['terms-1']))).toEqual([age]);
  expect(missingItems(items, new Set(['terms-1', 'age-1']))).toEqual([]);
  expect(signupDecisions(items, new Set(['terms-1', 'age-1']))).toEqual({
    source: 'signup',
    decisions: [
      { purpose: 'terms', version: 'terms-1', granted: true },
      { purpose: 'age_18_plus', version: 'age-1', granted: true },
      { purpose: 'analytics', version: 'analytics-1', granted: false },
    ],
  });
});

test('consentErrorText tells changed wording from a failed request', () => {
  expect(consentErrorText(new Error('x', { cause: { code: 'TEXT_CHANGED' } }))).toMatch(/updated/);
  expect(consentErrorText(new Error('x'))).toMatch(/connection/);
});

test('legalBlocks reads headings, lists and paragraphs', () => {
  expect(legalBlocks('## One\n\nText.\n\n- a\n- b\n')).toEqual([
    { kind: 'heading', text: 'One' },
    { kind: 'paragraph', text: 'Text.' },
    { kind: 'bullet', text: 'a' },
    { kind: 'bullet', text: 'b' },
  ]);
});
