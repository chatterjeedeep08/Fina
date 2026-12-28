import { describe, expect, test } from 'vitest';
import { authConfig, ConfigError, loadConfig } from './config';

const base = { APP_ENV: 'local', DATABASE_URL: 'postgres://u:p@localhost:5432/fina' };

describe('loadConfig', () => {
  test('applies defaults', () => {
    expect(loadConfig(base)).toMatchObject({
      PORT: 3000,
      HOST: '0.0.0.0',
      GIT_COMMIT: 'dev',
      APP_VERSION: '0.0.0',
    });
  });

  test('names every missing or invalid variable', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(ConfigError);
    try {
      loadConfig({ PORT: 'abc' });
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain('APP_ENV');
      expect(msg).toContain('DATABASE_URL');
      expect(msg).toContain('PORT');
    }
  });

  test('rejects a non-Postgres database URL', () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: 'mysql://x/y' })).toThrow(/DATABASE_URL/);
  });

  test('requires a Sentry DSN outside local and test', () => {
    expect(() => loadConfig({ ...base, APP_ENV: 'staging' })).toThrow(/SENTRY_DSN/);
    expect(
      loadConfig({ ...base, APP_ENV: 'staging', SENTRY_DSN: 'https://k@o1.ingest.de.sentry.io/1' })
        .SENTRY_DSN,
    ).toBeDefined();
  });

  test('parses CORS origins as a list of URLs', () => {
    expect(
      loadConfig({ ...base, CORS_ORIGINS: 'http://localhost:8081, http://localhost:19006' })
        .CORS_ORIGINS,
    ).toEqual(['http://localhost:8081', 'http://localhost:19006']);
    expect(() => loadConfig({ ...base, CORS_ORIGINS: 'not a url' })).toThrow(/CORS_ORIGINS/);
  });

  test('treats empty strings as unset', () => {
    expect(loadConfig({ ...base, SENTRY_DSN: '', BEDROCK_REGION: '' }).BEDROCK_REGION).toBe(
      undefined,
    );
  });

  describe('sign-in settings', () => {
    const staging = {
      ...base,
      APP_ENV: 'staging',
      SENTRY_DSN: 'https://k@o1.ingest.de.sentry.io/1',
    };

    test('local development needs nothing set', () => {
      const auth = authConfig(loadConfig({ ...base, CORS_ORIGINS: 'http://localhost:8081' }));
      expect(auth.publicUrl).toBe('http://localhost:3000');
      expect(auth.trustedOrigins).toEqual(['http://localhost:8081', 'fina://', 'exp://']);
      expect(auth.webUrl).toBe('http://localhost:8081');
      expect(auth.google).toBeUndefined();
    });

    test('anywhere else, a missing secret or URL stops the API', () => {
      expect(() => authConfig(loadConfig(staging))).toThrow(/AUTH_SECRET[^]*API_PUBLIC_URL/);
      const auth = authConfig(
        loadConfig({
          ...staging,
          AUTH_SECRET: 'x'.repeat(32),
          API_PUBLIC_URL: 'https://app.example/api',
        }),
      );
      expect(auth.trustedOrigins).toEqual(['fina://']);
      expect(auth.webUrl).toBe('https://app.example');
    });

    test('Google sign-in needs both values, in the right places', () => {
      const id = '123-abc.apps.googleusercontent.com';
      const google = { GOOGLE_CLIENT_ID: ` ${id} `, GOOGLE_CLIENT_SECRET: 'GOCSPX-x' };
      expect(authConfig(loadConfig({ ...base, ...google })).google).toEqual({
        clientId: id,
        clientSecret: 'GOCSPX-x',
      });
      expect(() => loadConfig({ ...base, GOOGLE_CLIENT_ID: id })).toThrow(/GOOGLE_CLIENT_SECRET/);
      expect(() => loadConfig({ ...base, GOOGLE_CLIENT_SECRET: 'GOCSPX-x' })).toThrow(
        /GOOGLE_CLIENT_ID/,
      );
      expect(() =>
        loadConfig({ ...base, GOOGLE_CLIENT_ID: 'GOCSPX-x', GOOGLE_CLIENT_SECRET: id }),
      ).toThrow(/GOOGLE_CLIENT_ID: must end in/);
    });

    test('rejects a short secret and a trailing slash', () => {
      expect(() => loadConfig({ ...staging, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
      expect(() => loadConfig({ ...staging, API_PUBLIC_URL: 'https://a.example/' })).toThrow(
        /API_PUBLIC_URL/,
      );
    });
  });

  describe('Bedrock', () => {
    const india = {
      ...base,
      BEDROCK_REGION: 'ap-south-1',
      BEDROCK_AGENT_PROFILE_ID: 'in.anthropic.claude-sonnet-5',
      BEDROCK_FAST_PROFILE_ID: 'in.anthropic.claude-haiku-4-5-20251001-v1:0',
    };

    test('accepts India geography profiles in ap-south-1', () => {
      expect(loadConfig(india).BEDROCK_AGENT_PROFILE_ID).toBe('in.anthropic.claude-sonnet-5');
    });

    test('accepts an India profile ARN in ap-south-1', () => {
      const arn =
        'arn:aws:bedrock:ap-south-1:123456789012:inference-profile/in.anthropic.claude-sonnet-5';
      expect(loadConfig({ ...india, BEDROCK_AGENT_PROFILE_ID: arn }).BEDROCK_AGENT_PROFILE_ID).toBe(
        arn,
      );
    });

    test.each([
      ['global profile', 'global.anthropic.claude-sonnet-5'],
      ['APAC profile', 'apac.anthropic.claude-sonnet-5'],
      ['US profile', 'us.anthropic.claude-sonnet-5'],
      ['bare model id', 'anthropic.claude-sonnet-5'],
      ['ARN in another region', 'arn:aws:bedrock:us-east-1:123456789012:inference-profile/in.x'],
    ])('rejects a %s', (_, id) => {
      expect(() => loadConfig({ ...india, BEDROCK_AGENT_PROFILE_ID: id })).toThrow(
        /BEDROCK_AGENT_PROFILE_ID/,
      );
      expect(() => loadConfig({ ...india, BEDROCK_FAST_PROFILE_ID: id })).toThrow(
        /BEDROCK_FAST_PROFILE_ID/,
      );
    });

    test('rejects any region but ap-south-1', () => {
      expect(() => loadConfig({ ...india, BEDROCK_REGION: 'us-east-1' })).toThrow(/BEDROCK_REGION/);
    });

    test('requires the region once a profile is set', () => {
      const { BEDROCK_REGION: _, ...noRegion } = india;
      expect(() => loadConfig(noRegion)).toThrow(/BEDROCK_REGION/);
    });

    test('profiles stay optional until the agent exists', () => {
      expect(loadConfig(base).BEDROCK_AGENT_PROFILE_ID).toBeUndefined();
    });
  });
});
