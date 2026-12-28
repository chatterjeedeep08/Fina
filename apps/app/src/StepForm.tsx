import type { Profile, StepAnswer } from '@fina/api-client';
import type { OnboardingStep } from '@fina/contracts';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './controls';
import { readForm, type Forms } from './onboarding';
import { stepBody, stepText, type StepBody } from './OnboardingSteps';
import { fontSize, space, useTheme } from './theme';
import { useAnswerStep } from './use-profile';

interface StepFormProps<S extends OnboardingStep> {
  step: S;
  profile: Profile;
  form: Forms[S];
  onChange: (form: Forms[S]) => void;
  saveLabel: string;
  onSaved: (profile: Profile) => void;
  /** What goes under the save button. */
  footer: (saving: boolean) => ReactNode;
}

/** The questions of one step and the button that saves them. */
export function StepForm<S extends OnboardingStep>({
  step,
  profile,
  form,
  onChange,
  saveLabel,
  onSaved,
  footer,
}: StepFormProps<S>) {
  const { colors } = useTheme();
  const save = useAnswerStep();
  const [problem, setProblem] = useState('');

  const { countries, answers } = profile;
  const country = answers.country ?? countries[0];
  if (!country) return null;
  const { currency } = country;
  const Body: StepBody<S> = stepBody[step];
  const { title, lead } = stepText[step];

  function submit() {
    const read = readForm[step](form, currency);
    if ('problem' in read) {
      setProblem(read.problem);
      return;
    }
    setProblem('');
    save.mutate({ step, answer: read.answer } as StepAnswer, { onSuccess: onSaved });
  }

  return (
    <>
      <Text role="heading" style={[styles.title, { color: colors.text }]}>
        {title}
      </Text>
      <Text style={[styles.lead, { color: colors.textMuted }]}>{lead}</Text>

      <View style={styles.body}>
        <Body
          form={form}
          onChange={(next) => {
            setProblem('');
            onChange(next);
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
        {problem || (save.isError ? 'Could not save. Check your connection and try again.' : '')}
      </Text>
      <Button label={saveLabel} busy={save.isPending} onPress={submit} />
      {footer(save.isPending)}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.xl, fontWeight: '700', marginBottom: space.sm },
  lead: { fontSize: fontSize.md, lineHeight: 24, marginBottom: space.lg },
  body: { gap: space.lg },
  error: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginVertical: space.sm },
});
