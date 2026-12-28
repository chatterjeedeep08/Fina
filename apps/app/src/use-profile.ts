import {
  answerProfileStep,
  getProfile,
  type Consents,
  type Profile,
  type StepAnswer,
} from '@fina/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { onboardingEvents } from './analytics';
import { api } from './api';
import { authClient } from './auth';
import { track } from './track';

/** The signed-in user's onboarding answers. The API refuses it before consent. */
export function useProfile({ enabled = true }: { enabled?: boolean } = {}) {
  const userId = authClient.useSession().data?.user.id;
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: () => getProfile(api),
    enabled: enabled && userId !== undefined,
  });
}

export function useAnswerStep() {
  const queryClient = useQueryClient();
  const userId = authClient.useSession().data?.user.id;
  return useMutation({
    mutationFn: (body: StepAnswer) => answerProfileStep(api, body),
    onSuccess: (profile) => {
      const before = queryClient.getQueryData<Profile>(['profile', userId]);
      queryClient.setQueryData<Profile>(['profile', userId], profile);
      const consents = queryClient.getQueryData<Consents>(['consents', userId]);
      track(userId, consents, onboardingEvents(before, profile));
    },
    // Agreement may have lapsed because a text changed.
    onError: () => queryClient.invalidateQueries({ queryKey: ['consents', userId] }),
  });
}
