import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { queryClient } from '../src/api';
import { authClient } from '../src/auth';
import { appView } from '../src/consent';
import { Button } from '../src/controls';
import { Screen } from '../src/Placeholder';
import { nextSessionView, type SessionView } from '../src/session';
import { fontSize, space, useTheme } from '../src/theme';
import { useConsents } from '../src/use-consents';
import { useProfile } from '../src/use-profile';

export { ErrorBoundary } from 'expo-router';

/** Puts the tabs under a page opened by its address or reloaded, so it has a way back. */
export const unstable_settings = { anchor: '(tabs)' };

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
  const sessionView = nextSessionView(previous, {
    hasSession: userId !== undefined,
    isPending: session.isPending,
    failed: session.error !== null,
  });
  if (sessionView !== previous) setView(sessionView);

  const consents = useConsents();
  const profile = useProfile({ enabled: consents.data?.complete === true });
  const view = appView(sessionView, consents, profile);

  // Nothing fetched for one account may be shown to the next.
  useEffect(
    () => () => {
      if (userId !== undefined) queryClient.clear();
    },
    [userId],
  );

  function retry() {
    void session.refetch();
    if (userId !== undefined) void consents.refetch();
    if (consents.data?.complete) void profile.refetch();
  }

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
        <Button label="Try again" onPress={retry} />
      </Screen>
    );
  }
  return (
    <Stack>
      <Stack.Protected guard={view === 'app'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="answers/index" options={{ title: 'About you' }} />
        <Stack.Screen name="answers/[step]" options={{ title: 'Change your answer' }} />
        <Stack.Screen name="accounts/new" options={{ title: 'Add an account' }} />
        <Stack.Screen name="accounts/[id]/index" options={{ title: 'Account' }} />
        <Stack.Screen name="accounts/[id]/edit" options={{ title: 'Edit account' }} />
        <Stack.Screen name="accounts/[id]/import" options={{ title: 'Import a statement' }} />
        <Stack.Screen name="accounts/[id]/imports" options={{ title: 'Imported statements' }} />
        <Stack.Screen name="transactions/index" options={{ title: 'Transactions' }} />
        <Stack.Screen name="transactions/new" options={{ title: 'Add a transaction' }} />
        <Stack.Screen name="transactions/[id]/index" options={{ title: 'Edit transaction' }} />
        <Stack.Screen name="transactions/[id]/category" options={{ title: 'Category' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
      </Stack.Protected>
      <Stack.Protected guard={view === 'consent'}>
        <Stack.Screen name="consent" options={{ headerShown: false, title: 'Before you start' }} />
      </Stack.Protected>
      <Stack.Protected guard={view === 'onboarding'}>
        <Stack.Screen name="onboarding" options={{ headerShown: false, title: 'About you' }} />
      </Stack.Protected>
      <Stack.Protected guard={view === 'signedOut'}>
        <Stack.Screen name="sign-in" options={{ headerShown: false, title: 'Sign in' }} />
      </Stack.Protected>
    </Stack>
  );
}
