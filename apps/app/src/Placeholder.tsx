import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fontSize, space, useTheme } from './theme';

export function Screen({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={[styles.screen, { backgroundColor: colors.background }]}>{children}</View>;
}

export function Placeholder({ title, note }: { title: string; note: string }) {
  const { colors } = useTheme();
  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  title: { fontSize: fontSize.xl, fontWeight: '600', marginBottom: space.sm },
  note: { fontSize: fontSize.md, textAlign: 'center' },
});
