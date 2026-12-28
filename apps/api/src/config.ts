import { z } from 'zod';

/**
 * Bedrock must stay in India: requests go to ap-south-1 and use an India
 * geography inference profile (ID prefix `in.`), which keeps inference in
 * ap-south-1 / ap-south-2. A global or other-geography profile fails here,
 * so a misconfigured deploy stops at boot instead of sending data abroad.
 */
const INDIA_PROFILE =
  /^(?:arn:aws:bedrock:ap-south-1:\d{12}:(?:application-)?inference-profile\/)?in\.[a-z0-9.:-]+$/;

const indiaProfileId = z
  .string()
  .regex(INDIA_PROFILE, 'must be an India geography inference profile (starting "in.")');

/** Treats empty strings as unset, which is how ECS and .env files often pass them. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const configSchema = z
  .object({
    APP_ENV: z.enum(['local', 'test', 'staging', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().default('0.0.0.0'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    SENTRY_DSN: optional(z.url()),
    APP_VERSION: z.string().default('0.0.0'),
    GIT_COMMIT: z.string().default('dev'),
    /** Comma-separated browser origins allowed to call the API. Local web dev only. */
    CORS_ORIGINS: optional(
      z
        .string()
        .transform((v) => v.split(',').map((o) => o.trim()))
        .pipe(z.array(z.url())),
    ),
    /** Signs session cookies and keys the hashes of sign-in codes. */
    AUTH_SECRET: optional(z.string().min(32)),
    /** Where clients reach the API, e.g. https://app.example/api. No trailing slash. */
    API_PUBLIC_URL: optional(z.url().regex(/[^/]$/, 'must not end with a slash')),
    /** The Google "Web application" OAuth client. Set both, or neither to leave Google sign-in off. */
    GOOGLE_CLIENT_ID: optional(
      z
        .string()
        .trim()
        .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, 'must end in .apps.googleusercontent.com'),
    ),
    GOOGLE_CLIENT_SECRET: optional(z.string().trim().min(1)),
    /** Which regional cell this is. New users are recorded as belonging to it. */
    DATA_REGION: z.enum(['in', 'eu']).default('in'),
    BEDROCK_REGION: optional(z.literal('ap-south-1', 'must be ap-south-1')),
    BEDROCK_AGENT_PROFILE_ID: optional(indiaProfileId),
    BEDROCK_FAST_PROFILE_ID: optional(indiaProfileId),
  })
  .superRefine((c, ctx) => {
    const profileSet = c.BEDROCK_AGENT_PROFILE_ID ?? c.BEDROCK_FAST_PROFILE_ID;
    if (profileSet !== undefined && c.BEDROCK_REGION === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['BEDROCK_REGION'],
        message: 'must be set to ap-south-1 when a Bedrock profile is set',
      });
    }
    if ((c.GOOGLE_CLIENT_ID === undefined) !== (c.GOOGLE_CLIENT_SECRET === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: [c.GOOGLE_CLIENT_ID === undefined ? 'GOOGLE_CLIENT_ID' : 'GOOGLE_CLIENT_SECRET'],
        message: 'is missing: Google sign-in needs both the client ID and the secret',
      });
    }
    if (c.APP_ENV !== 'local' && c.APP_ENV !== 'test' && c.SENTRY_DSN === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['SENTRY_DSN'],
        message: `is required in ${c.APP_ENV}`,
      });
    }
  });

export type Config = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** Parses the environment. Throws a ConfigError naming every bad variable. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = configSchema.safeParse(env);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => `  ${i.path.join('.') || '(root)'}: ${i.message}`);
  throw new ConfigError(`Invalid environment:\n${lines.join('\n')}`);
}

/** Not a secret: it only protects a developer's own local database. */
const LOCAL_AUTH_SECRET = 'fina-local-development-only-secret';

export interface AuthConfig {
  secret: string;
  publicUrl: string;
  trustedOrigins: string[];
  /** Where the web app is served. Google sign-in returns there. No trailing slash. */
  webUrl: string;
  google?: { clientId: string; clientSecret: string };
}

/**
 * Sign-in settings for the API process. Local development and tests get
 * defaults; anywhere else a missing value throws, so a deploy without its own
 * secret stops at boot. The worker never calls this and needs neither value.
 */
export function authConfig(config: Config): AuthConfig {
  const local = config.APP_ENV === 'local' || config.APP_ENV === 'test';
  const secret = config.AUTH_SECRET ?? (local ? LOCAL_AUTH_SECRET : undefined);
  const publicUrl =
    config.API_PUBLIC_URL ?? (local ? `http://localhost:${String(config.PORT)}` : undefined);
  if (secret === undefined || publicUrl === undefined) {
    const missing = [
      ...(secret === undefined ? ['AUTH_SECRET'] : []),
      ...(publicUrl === undefined ? ['API_PUBLIC_URL'] : []),
    ];
    throw new ConfigError(
      `Invalid environment:\n${missing.map((m) => `  ${m}: is required in ${config.APP_ENV}`).join('\n')}`,
    );
  }
  return {
    secret,
    publicUrl,
    trustedOrigins: [
      ...(config.CORS_ORIGINS ?? []),
      // The mobile app's URL scheme, and Expo Go's during development.
      'fina://',
      ...(local ? ['exp://'] : []),
    ],
    // Deployed, the web app and the API share an origin. Locally Expo serves it.
    webUrl: local
      ? (config.CORS_ORIGINS?.[0] ?? 'http://localhost:8081').replace(/\/$/, '')
      : new URL(publicUrl).origin,
    ...(config.GOOGLE_CLIENT_ID !== undefined &&
      config.GOOGLE_CLIENT_SECRET !== undefined && {
        google: { clientId: config.GOOGLE_CLIENT_ID, clientSecret: config.GOOGLE_CLIENT_SECRET },
      }),
  };
}
