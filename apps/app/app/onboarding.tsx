import type { Profile } from '@fina/api-client';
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
import { startForm, stepAfter, stepBefore, stepNumber, type Forms } from '../src/onboarding';
import { StepForm } from '../src/StepForm';
import { fontSize, space, useTheme } from '../src/theme';
import { useProfile } from '../src/use-profile';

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
  const [signOutFailed, setSignOutFailed] = useState(false);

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

  async function signOut() {
    setSignOutFailed(false);
    const result = await authClient.signOut().catch(() => ({ error: {} }));
    setSignOutFailed(Boolean(result.error));
  }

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
          <StepForm
            step={step}
            profile={profile}
            form={draft ?? startForm[step](profile.answers, profile.countries)}
            onChange={onDraft}
            saveLabel={stepAfter(step) ? 'Continue' : 'Finish'}
            onSaved={onSaved}
            footer={(saving) =>
              before === undefined ? (
                <>
                  <Button quiet label="Sign out" disabled={saving} onPress={() => void signOut()} />
                  {signOutFailed && (
                    <Text role="alert" style={[styles.error, { color: colors.negative }]}>
                      Could not sign out. Check your connection and try again.
                    </Text>
                  )}
                </>
              ) : (
                <Button
                  quiet
                  label="Back"
                  disabled={saving}
                  onPress={() => {
                    onBack(before);
                  }}
                />
              )
            }
          />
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
  error: { fontSize: fontSize.sm, lineHeight: 20 },
});
