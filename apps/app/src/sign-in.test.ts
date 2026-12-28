import { expect, test } from 'vitest';
import {
  cleanCode,
  closesCode,
  googleReturnText,
  looksLikeEmail,
  signInErrorText,
} from './sign-in';

test('looksLikeEmail catches typos without being strict', () => {
  expect(looksLikeEmail(' a.b+c@example.co.in ')).toBe(true);
  for (const bad of ['', 'a', 'a@b', 'a b@c.in', '@c.in']) expect(looksLikeEmail(bad)).toBe(false);
});

test('cleanCode accepts pasted codes with spaces', () => {
  expect(cleanCode('123 456')).toBe('123456');
  expect(cleanCode('12a3')).toBe('123');
  expect(cleanCode('1234567')).toBe('123456');
});

test('signInErrorText says what to do next', () => {
  expect(signInErrorText({ status: 400, code: 'INVALID_OTP' })).toMatch(/not right/);
  expect(signInErrorText({ status: 429, code: 'TOO_MANY_CODES', retryAfterSeconds: 61 })).toMatch(
    /in 2 minutes/,
  );
  expect(signInErrorText({ status: 429, code: 'TOO_MANY_CODES', retryAfterSeconds: 5 })).toMatch(
    /in 1 minute\./,
  );
  expect(signInErrorText({ status: 0 })).toMatch(/Cannot reach/);
  expect(signInErrorText({ status: 500 })).toMatch(/went wrong/);
});

test('the fifth wrong try closes a code, other failures do not', () => {
  expect(closesCode({ code: 'INVALID_OTP' }, 4)).toBe(false);
  expect(closesCode({ code: 'INVALID_OTP' }, 5)).toBe(true);
  expect(closesCode({ code: 'TOO_MANY_ATTEMPTS' }, 1)).toBe(true);
  expect(closesCode({}, 5)).toBe(false);
});

test('googleReturnText explains a failed trip to Google', () => {
  expect(googleReturnText(undefined)).toBeNull();
  expect(googleReturnText('access_denied')).toMatch(/cancelled/);
  expect(googleReturnText('email_not_vouched')).toMatch(/code by email/);
  expect(googleReturnText('state_mismatch')).toMatch(/too long/);
  expect(googleReturnText('anything_else')).toMatch(/did not work/);
});
