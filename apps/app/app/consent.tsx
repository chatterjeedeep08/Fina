import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authClient } from '../src/auth';
import { consentErrorText, itemsToAsk, missingItems, signupDecisions } from '../src/consent';
import { ConsentText } from '../src/ConsentText';
import { Button, Checkbox } from '../src/controls';
import { fontSize, space, useTheme } from '../src/theme';
import { useConsents, useRecordConsents } from '../src/use-consents';

export default function Consent() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const consents = useConsents();
  const record = useRecordConsents();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [tried, setTried] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const items = consents.data ? itemsToAsk(consents.data) : [];
  const missing = missingItems(items, ticked);

  function submit() {
    setTried(true);
    setSignOutFailed(false);
    // On success the root layout leaves this screen.
    if (missing.length === 0) record.mutate(signupDecisions(items, ticked));
  }

  async function signOut() {
    setSignOutFailed(false);
    const result = await authClient.signOut().catch(() => ({ error: {} }));
    setSignOutFailed(Boolean(result.error));
  }

  const error = signOutFailed
    ? 'Could not sign out. Check your connection and try again.'
    : tried && missing.length > 0
      ? `Still needed to continue: ${missing.map((i) => i.title).join(', ')}.`
      : record.error
        ? consentErrorText(record.error)
        : '';

  const section = (title: string, required: boolean) => {
    const shown = items.filter((i) => i.required === required);
    if (shown.length === 0) return null;
    return (
      <>
        <Text style={[styles.section, { color: colors.textMuted }]}>{title}</Text>
        {shown.map((item) => (
          <View key={item.version} style={[styles.item, { borderColor: colors.border }]}>
            <ConsentText item={item} />
            <Checkbox
              label={item.statement}
              checked={ticked.has(item.version)}
              missing={tried && missing.includes(item)}
              onChange={(on) => {
                const next = new Set(ticked);
                if (on) next.add(item.version);
                else next.delete(item.version);
                setTicked(next);
              }}
            />
          </View>
        ))}
      </>
    );
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg },
      ]}
    >
      <View style={styles.column}>
        <Text role="heading" style={[styles.title, { color: colors.text }]}>
          Before you start
        </Text>
        <Text style={[styles.lead, { color: colors.textMuted }]}>
          Please read what Fina does with your information and choose what you agree to.
        </Text>
        {section('Needed to use Fina', true)}
        {section('Optional. You can change these any time in Settings.', false)}
        <Text
          role="alert"
          accessibilityLiveRegion="polite"
          style={[styles.error, { color: colors.negative }]}
        >
          {error}
        </Text>
        <Button label="Agree and continue" busy={record.isPending} onPress={submit} />
        <Button quiet label="Sign out" disabled={record.isPending} onPress={() => void signOut()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: space.lg },
  column: { width: '100%', maxWidth: 560 },
  title: { fontSize: fontSize.xl, fontWeight: '700', marginBottom: space.sm },
  lead: { fontSize: fontSize.md, lineHeight: 24 },
  section: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  item: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: space.md,
    paddingBottom: space.sm,
    marginBottom: space.md,
  },
  error: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginBottom: space.sm },
});
