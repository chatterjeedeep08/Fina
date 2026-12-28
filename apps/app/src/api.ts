import { createApiClient } from '@fina/api-client';
import { QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { authClient } from './auth';
import { apiUrl } from './config';

export const api = createApiClient({
  baseUrl: apiUrl,
  // Browsers attach the session cookie themselves.
  ...(Platform.OS === 'web' && { credentials: 'include' as const }),
});

if (Platform.OS !== 'web') {
  api.use({
    async onRequest({ request }) {
      const cookie = await authClient.getCookie();
      if (cookie) request.headers.set('cookie', cookie);
      return request;
    },
  });
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
    // Offline, fail and say so. The default waits for a connection, which
    // leaves the button spinning with no explanation.
    mutations: { networkMode: 'always' },
  },
});
