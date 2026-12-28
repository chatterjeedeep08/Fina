import type { Profile } from '@fina/api-client';
import { onboardingSteps, type OnboardingStep } from '@fina/contracts';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../src/controls';
import { startForm } from '../../src/onboarding';
import { StepForm } from '../../src/StepForm';
import { space, useTheme } from '../../src/theme';
import { useProfile } from '../../src/use-profile';

/** Back to the list, also when this page was opened by its address. */
const toList = () => {
  router.dismissTo('/answers');
};

export default function ChangeAnswer() {
  const params = useLocalSearchParams<{ step: string }>();
  const { data: profile } = useProfile();
  const step = onboardingSteps.find((s) => s === params.step);
  if (!step) return <Redirect href="/answers" />;
  if (!profile) return null;
  return <ChangeStep key={step} step={step} profile={profile} />;
}

function ChangeStep({ step, profile }: { step: OnboardingStep; profile: Profile }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(() => startForm[step](profile.answers, profile.countries));

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.lg }]}
    >
      <View style={styles.column}>
        <StepForm
          step={step}
          profile={profile}
          form={form}
          onChange={setForm}
          saveLabel="Save"
          onSaved={toList}
          footer={(saving) => <Button quiet label="Cancel" disabled={saving} onPress={toList} />}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { alignItems: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: 560 },
});
