import { expoClient } from '@better-auth/expo/client';
import { emailOTPClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { apiUrl } from './config';

/**
 * On web the session is an httpOnly cookie the browser keeps. On iOS and
 * Android the Expo plugin keeps that same cookie in the Keychain or Keystore,
 * plus a copy of the session so the app opens signed in when offline.
 */
export const authClient = createAuthClient({
  baseURL: `${apiUrl}/auth`,
  plugins: [
    expoClient({
      scheme: 'fina',
      storagePrefix: 'fina',
      cookiePrefix: 'fina',
      storage: SecureStore,
    }),
    emailOTPClient(),
  ],
});
