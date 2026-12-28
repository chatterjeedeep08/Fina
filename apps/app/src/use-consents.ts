import {
  getConsents,
  recordConsents,
  type ConsentDecisions,
  type Consents,
} from '@fina/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { signupEvents } from './analytics';
import { api } from './api';
import { authClient } from './auth';
import { track } from './track';

/** The signed-in user's consents, and what they are asked to agree to. */
export function useConsents() {
  const userId = authClient.useSession().data?.user.id;
  return useQuery({
    queryKey: ['consents', userId],
    queryFn: () => getConsents(api),
    enabled: userId !== undefined,
  });
}

export function useRecordConsents() {
  const queryClient = useQueryClient();
  const userId = authClient.useSession().data?.user.id;
  const queryKey = ['consents', userId];
  return useMutation({
    mutationFn: (body: ConsentDecisions) => recordConsents(api, body),
    onSuccess: async (consents) => {
      const before = queryClient.getQueryData<Consents>(queryKey);
      // A fetch still under way may carry the old choices.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Consents>(queryKey, consents);
      track(userId, consents, signupEvents(before, consents));
    },
    // The texts may have changed since they were fetched.
    onError: () => queryClient.invalidateQueries({ queryKey }),
  });
}
