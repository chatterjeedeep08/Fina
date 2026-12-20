import type { LoggerOptions } from 'pino';

export const REDACTED = '[redacted]';

/** Field names that may carry financial or personal data, matched at any depth. */
const SENSITIVE_KEY = /^(amount.*|description|merchant.*|message|narration|note|email|phone)$/i;

/** Paths pino's fast redaction removes outright. */
const REDACT_PATHS = [
  'req.body',
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'body',
  'authorization',
  'cookie',
  'headers.authorization',
  'headers.cookie',
];

function isPlainObject(value: object): value is Record<string, unknown> {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Replaces values of sensitive-looking keys in plain objects and arrays, at
 * any depth. Returns a copy. Class instances (requests, errors) pass through
 * untouched for pino's serializers and the path-based redaction to handle.
 */
export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEY.test(k) ? REDACTED : scrub(v, depth + 1);
  }
  return out;
}

export function loggerOptions(level: string): LoggerOptions {
  return {
    level,
    redact: { paths: REDACT_PATHS, censor: REDACTED },
    formatters: {
      // Runs on the merged log object before it is written; `msg` is added
      // after this, so log messages themselves are kept.
      log: (obj) => scrub(obj) as Record<string, unknown>,
    },
  };
}
