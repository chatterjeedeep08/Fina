import type { ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './controls';
import { Screen } from './Placeholder';
import { fontSize, space, useTheme } from './theme';

/** A scrolling page with one readable column, for forms and short lists. */
export function Page({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.lg }]}
    >
      <View style={styles.column}>{children}</View>
    </ScrollView>
  );
}

interface LoadingProps {
  failed: boolean;
  onRetry: () => void;
}

/** What a page shows until its data is there. */
export function Loading({ failed, onRetry }: LoadingProps) {
  const { colors } = useTheme();
  return (
    <Screen>
      {failed ? (
        <>
          <Text role="alert" style={[styles.failed, { color: colors.text }]}>
            Could not load this. Check your connection.
          </Text>
          <Button label="Try again" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Loading" color={colors.tint} />
      )}
    </Screen>
  );
}

/** Problems with a form, or with saving it. Keeps its space when there are none. */
export function Problem({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text
      role="alert"
      accessibilityLiveRegion="polite"
      style={[styles.problem, { color: colors.negative }]}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  scroll: { alignItems: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: 560, gap: space.lg },
  failed: { fontSize: fontSize.md, marginBottom: space.lg },
  problem: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20 },
});
