import { onboardingSteps } from '@fina/contracts';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { answerLines, answerTitle } from '../../src/answer-text';
import { fontSize, space, useTheme } from '../../src/theme';
import { useProfile } from '../../src/use-profile';

/** The onboarding answers, each of which opens for changing. */
export default function Answers() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: profile } = useProfile();
  if (!profile) return null;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.lg }]}
    >
      <View style={styles.column}>
        <Text style={[styles.lead, { color: colors.textMuted }]}>
          Fina works from these answers. Change them when your situation changes.
        </Text>
        {onboardingSteps.map((step) => {
          const title = answerTitle[step];
          const lines = answerLines(step, profile.answers);
          const text = (
            <View style={styles.rowText}>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
              {lines.map((line, i) => (
                <Text key={i} style={[styles.line, { color: colors.textMuted }]}>
                  {line}
                </Text>
              ))}
            </View>
          );
          const row = [styles.row, { borderColor: colors.border }];
          // With one country there is nothing to change it to.
          if (step === 'country' && profile.countries.length === 1) {
            return (
              <View key={step} style={row}>
                {text}
              </View>
            );
          }
          return (
            <Pressable
              key={step}
              role="button"
              aria-label={`Change ${title}. ${lines.join('. ')}`}
              onPress={() => {
                router.push({ pathname: '/answers/[step]', params: { step } });
              }}
              style={({ pressed }) => [...row, { opacity: pressed ? 0.6 : 1 }]}
            >
              {text}
              <Text style={[styles.change, { color: colors.tint }]}>Change</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { alignItems: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: 560 },
  lead: { fontSize: fontSize.md, lineHeight: 24, marginBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.md,
  },
  rowText: { flex: 1, gap: space.xs },
  title: { fontSize: fontSize.md, fontWeight: '600' },
  line: { fontSize: fontSize.sm, lineHeight: 18 },
  change: { fontSize: fontSize.md, fontWeight: '600' },
});
