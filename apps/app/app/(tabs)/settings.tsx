import { getMe } from '@fina/api-client';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '../../src/api';
import { authClient } from '../../src/auth';
import { Button } from '../../src/controls';
import { Screen } from '../../src/Placeholder';
import { fontSize, space, useTheme } from '../../src/theme';

export default function Settings() {
  const { colors } = useTheme();
  const me = useQuery({ queryKey: ['me'], queryFn: () => getMe(api) });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setBusy(true);
    setFailed(false);
    const result = await authClient.signOut().catch(() => ({ error: {} }));
    setBusy(false);
    setFailed(Boolean(result.error));
  }

  return (
    <Screen>
      <View style={styles.box}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Signed in as</Text>
        <Text style={[styles.email, { color: colors.text }]}>
          {me.data?.email ?? (me.isError ? 'Could not load your account' : '…')}
        </Text>
        <Button
          quiet
          label="About you"
          onPress={() => {
            router.push('/answers');
          }}
        />
        <Button
          quiet
          label="Privacy"
          onPress={() => {
            router.push('/privacy');
          }}
        />
        <Button label="Sign out" busy={busy} onPress={() => void signOut()} />
        {failed && (
          <Text accessibilityRole="alert" style={[styles.error, { color: colors.negative }]}>
            Could not sign out. Check your connection and try again.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: 400 },
  label: { fontSize: fontSize.sm },
  email: { fontSize: fontSize.lg, fontWeight: '600', marginBottom: space.lg },
  error: { fontSize: fontSize.sm, marginTop: space.sm },
});
