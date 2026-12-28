import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { queryClient } from '../src/api';
import { authClient } from '../src/auth';
import { Button } from '../src/controls';
import { Screen } from '../src/Placeholder';
import { nextSessionView, type SessionView } from '../src/session';
import { fontSize, space, useTheme } from '../src/theme';

export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  const { scheme } = useTheme();
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Pages />
        <StatusBar style="auto" />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function Pages() {
  const { colors } = useTheme();
  const session = authClient.useSession();
  const userId = session.data?.user.id;

  const [previous, setView] = useState<SessionView>('loading');
  const view = nextSessionView(previous, {
    hasSession: userId !== undefined,
    isPending: session.isPending,
    failed: session.error !== null,
  });
  if (view !== previous) setView(view);

  // Nothing fetched for one account may be shown to the next.
  useEffect(
    () => () => {
      if (userId !== undefined) queryClient.clear();
    },
    [userId],
  );

  if (view === 'loading') {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel="Loading" color={colors.tint} />
      </Screen>
    );
  }
  if (view === 'unreachable') {
    return (
      <Screen>
        <Text style={{ color: colors.text, fontSize: fontSize.md, marginBottom: space.lg }}>
          Cannot reach Fina. Check your connection.
        </Text>
        <Button label="Try again" onPress={() => void session.refetch()} />
      </Screen>
    );
  }
  return (
    <Stack>
      <Stack.Protected guard={view === 'signedIn'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={view === 'signedOut'}>
        <Stack.Screen name="sign-in" options={{ headerShown: false, title: 'Sign in' }} />
      </Stack.Protected>
    </Stack>
  );
}
