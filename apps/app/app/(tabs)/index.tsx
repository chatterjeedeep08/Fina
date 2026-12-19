import { getHealth } from '@fina/api-client';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text } from 'react-native';
import { api } from '../../src/api';
import { apiUrl, appEnv } from '../../src/config';
import { healthLabel, type HealthState } from '../../src/health';
import { Screen } from '../../src/Placeholder';
import { fontSize, space, useTheme } from '../../src/theme';

export default function Home() {
  const { colors } = useTheme();
  const health = useQuery({ queryKey: ['health'], queryFn: () => getHealth(api) });

  const state: HealthState = health.isPending
    ? { kind: 'loading' }
    : health.isError
      ? { kind: 'error', message: health.error.message }
      : { kind: 'ok', health: health.data };

  const color =
    state.kind === 'ok' ? colors.positive : state.kind === 'error' ? colors.negative : colors.text;

  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>Fina</Text>
      <Text accessibilityRole="text" style={[styles.status, { color }]}>
        {healthLabel(state)}
      </Text>
      <Text style={[styles.meta, { color: colors.textMuted }]}>
        {appEnv} · {apiUrl}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.xl, fontWeight: '700', marginBottom: space.lg },
  status: { fontSize: fontSize.lg, fontWeight: '600' },
  meta: { fontSize: fontSize.sm, marginTop: space.sm },
});
