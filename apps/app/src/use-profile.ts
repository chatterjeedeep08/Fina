import { answerProfileStep, getProfile, type Profile, type StepAnswer } from '@fina/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { authClient } from './auth';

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
      queryClient.setQueryData<Profile>(['profile', userId], profile);
    },
    // Agreement may have lapsed because a text changed.
    onError: () => queryClient.invalidateQueries({ queryKey: ['consents', userId] }),
  });
}
