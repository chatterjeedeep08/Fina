/** What a failed sign-in request carries, from Better Auth or our own routes. */
export interface SignInError {
  status?: number;
  code?: string | undefined;
  retryAfterSeconds?: number;
}

/** Cheap check before asking the API, which does the real validation. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Keeps digits only, so a pasted "123 456" works. */
export function cleanCode(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export function signInErrorText(error: SignInError): string {
  switch (error.code) {
    case 'INVALID_OTP':
      return 'That code is not right. Check it, or send a new one.';
    case 'OTP_EXPIRED':
      return 'That code has expired. Send a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many wrong codes. Send a new one.';
    case 'TOO_MANY_CODES': {
      const minutes = Math.max(1, Math.ceil((error.retryAfterSeconds ?? 900) / 60));
      return `Too many codes sent to this address. Try again in ${String(minutes)} ${minutes === 1 ? 'minute' : 'minutes'}.`;
    }
    case 'EMAIL_UNAVAILABLE':
      return 'We cannot send codes right now. Try again later.';
    case 'GOOGLE_UNAVAILABLE':
      return 'Google sign-in is not available right now. Use your email instead.';
  }
  if (error.status === 400) return 'Check the email address and try again.';
  if (!error.status) return 'Cannot reach Fina. Check your connection and try again.';
  return 'Something went wrong. Try again.';
}

/** For the ?error= the API adds when a trip to Google ends without a sign-in. */
export function googleReturnText(error: string | undefined): string | null {
  switch (error) {
    case undefined:
      return null;
    case 'access_denied':
      return 'Google sign-in was cancelled. Try again, or use your email.';
    case 'email_not_vouched':
    case 'account_not_linked':
      return 'Google cannot confirm that this email address is still yours. Enter it here to get a code by email instead.';
    case 'state_mismatch':
      return 'That Google sign-in took too long or was already used. Try again.';
    default:
      return 'Google sign-in did not work. Try again, or use your email.';
  }
}
