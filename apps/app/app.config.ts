import type { ConfigContext, ExpoConfig } from 'expo/config';

type AppEnv = 'local' | 'staging';

/**
 * API base URL per environment. Pick with APP_ENV when starting or building:
 *   APP_ENV=staging pnpm start
 * API_URL overrides either, e.g. to reach a laptop from a phone on the LAN.
 */
const API_URLS: Record<AppEnv, string> = {
  local: 'http://localhost:3000',
  // CloudFront serves the web app and routes /api/* to the ALB.
  staging: 'https://staging.fina.example/api',
};

const appEnv: AppEnv = process.env.APP_ENV === 'staging' ? 'staging' : 'local';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appEnv === 'staging' ? 'Fina (staging)' : 'Fina (dev)',
  slug: 'fina',
  version: '0.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'fina',
  userInterfaceStyle: 'automatic',
  ios: { supportsTablet: true, bundleIdentifier: 'app.fina.dev' },
  android: {
    package: 'app.fina.dev',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
  },
  web: {
    bundler: 'metro',
    // A static single-page app, served from S3 behind CloudFront.
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#ffffff',
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    appEnv,
    apiUrl: process.env.API_URL ?? API_URLS[appEnv],
    // The project token is public. Without one, analytics is off for everyone.
    posthogKey: process.env.POSTHOG_KEY ?? '',
    posthogHost: process.env.POSTHOG_HOST || 'https://eu.i.posthog.com',
  },
});
