import { createApiClient } from '@fina/api-client';
import { QueryClient } from '@tanstack/react-query';
import { apiUrl } from './config';

export const api = createApiClient({ baseUrl: apiUrl });

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});
