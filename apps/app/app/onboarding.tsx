import type { Profile, StepAnswer } from '@fina/api-client';
import { onboardingSteps, type OnboardingStep } from '@fina/contracts';
import { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authClient } from '../src/auth';
import { Button } from '../src/controls';
import {
  readForm,
  startForm,
  stepAfter,
  stepBefore,
  stepNumber,
  type Forms,
} from '../src/onboarding';
import { stepBody, stepText, type StepBody } from '../src/OnboardingSteps';
import { fontSize, space, useTheme } from '../src/theme';
import { useAnswerStep, useProfile } from '../src/use-profile';

export default function Onboarding() {
  const { data: profile } = useProfile();
  /** Set while going back over earlier steps. */
  const [revisiting, setRevisiting] = useState<OnboardingStep | null>(null);
  /** Typed but not yet saved, so going back and forth loses nothing. */
  const [drafts, setDrafts] = useState<Partial<Forms>>({});

  // Once done, the root layout leaves this screen.
  if (!profile || profile.step === 'done') return null;
  const step = revisiting ?? profile.step;

  return (
    <StepPage
      key={step}
      step={step}
      profile={profile}
      draft={drafts[step]}
      onDraft={(form) => {
        setDrafts({ ...drafts, [step]: form });
      }}
      onBack={setRevisiting}
      onSaved={(saved) => {
        setDrafts({ ...drafts, [step]: undefined });
        const next = stepAfter(step);
        setRevisiting(next === undefined || next === saved.step ? null : next);
      }}
    />
  );
}

interface StepPageProps<S extends OnboardingStep> {
  step: S;
  profile: Profile;
  draft: Forms[S] | undefined;
  onDraft: (form: Forms[S]) => void;
  onBack: (step: OnboardingStep) => void;
  onSaved: (profile: Profile) => void;
}

function StepPage<S extends OnboardingStep>({
  step,
  profile,
  draft,
  onDraft,
  onBack,
  onSaved,
}: StepPageProps<S>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const save = useAnswerStep();
  const [problem, setProblem] = useState('');
  const [signOutFailed, setSignOutFailed] = useState(false);

  const { countries, answers } = profile;
  const country = answers.country ?? countries[0];
  const before = stepBefore(step);

  // Android's back button goes to the step before instead of closing the app.
  useEffect(() => {
    if (Platform.OS !== 'android' || before === undefined) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack(before);
      return true;
    });
    return () => {
      listener.remove();
    };
  }, [before, onBack]);

  if (!country) return null;
  const form = draft ?? startForm[step](answers, countries);
  const Body: StepBody<S> = stepBody[step];
  const { title, lead } = stepText[step];

  function submit(currency: Profile['countries'][number]['currency']) {
    setSignOutFailed(false);
    const read = readForm[step](form, currency);
    if ('problem' in read) {
      setProblem(read.problem);
      return;
    }
    setProblem('');
    save.mutate({ step, answer: read.answer } as StepAnswer, { onSuccess: onSaved });
  }

  async function signOut() {
    setSignOutFailed(false);
    const result = await authClient.signOut().catch(() => ({ error: {} }));
    setSignOutFailed(Boolean(result.error));
  }

  const error = signOutFailed
    ? 'Could not sign out. Check your connection and try again.'
    : problem || (save.isError ? 'Could not save. Check your connection and try again.' : '');
  const progress = `Step ${String(stepNumber(step))} of ${String(onboardingSteps.length)}`;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg },
        ]}
      >
        <View style={styles.column}>
          <Text style={[styles.progress, { color: colors.textMuted }]}>{progress}</Text>
          <View style={styles.bar} aria-hidden>
            {onboardingSteps.map((s) => (
              <View
                key={s}
                style={[
                  styles.barPart,
                  {
                    backgroundColor:
                      stepNumber(s) <= stepNumber(step) ? colors.tint : colors.surface,
                  },
                ]}
              />
            ))}
          </View>
          <Text role="heading" style={[styles.title, { color: colors.text }]}>
            {title}
          </Text>
          <Text style={[styles.lead, { color: colors.textMuted }]}>{lead}</Text>

          <View style={styles.body}>
            <Body
              form={form}
              onChange={(next) => {
                setProblem('');
                onDraft(next);
              }}
              countries={countries}
              country={country}
            />
          </View>

          <Text
            role="alert"
            accessibilityLiveRegion="polite"
            style={[styles.error, { color: colors.negative }]}
          >
            {error}
          </Text>
          <Button
            label={stepAfter(step) ? 'Continue' : 'Finish'}
            busy={save.isPending}
            onPress={() => {
              submit(country.currency);
            }}
          />
          {before !== undefined && (
            <Button
              quiet
              label="Back"
              disabled={save.isPending}
              onPress={() => {
                onBack(before);
              }}
            />
          )}
          {before === undefined && (
            <Button
              quiet
              label="Sign out"
              disabled={save.isPending}
              onPress={() => void signOut()}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: space.lg },
  column: { width: '100%', maxWidth: 560 },
  progress: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: space.sm },
  bar: { flexDirection: 'row', gap: space.xs, marginBottom: space.lg },
  barPart: { flex: 1, height: 4, borderRadius: 2 },
  title: { fontSize: fontSize.xl, fontWeight: '700', marginBottom: space.sm },
  lead: { fontSize: fontSize.md, lineHeight: 24, marginBottom: space.lg },
  body: { gap: space.lg },
  error: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginVertical: space.sm },
});
