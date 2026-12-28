import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import googleLogo from '../assets/images/google-g.png';
import { authClient } from '../src/auth';
import { Button, Field } from '../src/controls';
import { cleanCode, googleReturnText, looksLikeEmail, signInErrorText } from '../src/sign-in';
import { fontSize, space, useTheme } from '../src/theme';

// Phones need their own Google client; see the README.
const hasGoogle = Platform.OS === 'web';

export default function SignIn() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState<'send' | 'check' | 'google' | null>(null);
  const { error: returned } = useLocalSearchParams<{ error?: string }>();
  const [error, setError] = useState(() => googleReturnText(returned));
  const [resent, setResent] = useState(false);

  const address = email.trim();

  // The browser's Back button from Google can restore this page as it was
  // left, with the button still busy.
  useEffect(() => {
    if (!hasGoogle) return;
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setBusy(null);
    };
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  async function goToGoogle() {
    if (busy) return;
    setBusy('google');
    setError(null);
    const result = await authClient.signIn
      .social({ provider: 'google' })
      .catch(() => ({ error: {} }));
    // On success the browser is already leaving for Google, so stay busy.
    if (result.error) {
      setBusy(null);
      setError(signInErrorText(result.error));
    }
  }

  async function sendCode(again: boolean) {
    if (busy) return;
    if (!looksLikeEmail(address)) {
      setError('Enter your email address, like name@example.com.');
      return;
    }
    setBusy('send');
    setError(null);
    setResent(false);
    const result = await authClient.emailOtp
      .sendVerificationOtp({ email: address, type: 'sign-in' })
      .catch(() => ({ error: {} }));
    setBusy(null);
    if (result.error) {
      setError(signInErrorText(result.error));
      return;
    }
    setCode('');
    setResent(again);
    setStep('code');
  }

  async function checkCode(value: string) {
    if (busy) return;
    if (value.length !== 6) {
      setError('Enter the 6 digits from the email.');
      return;
    }
    setBusy('check');
    setError(null);
    setResent(false);
    const result = await authClient.signIn
      .emailOtp({ email: address, otp: value })
      .catch(() => ({ error: {} }));
    // On success the session updates and the root layout leaves this screen.
    setBusy(null);
    if (result.error) {
      setCode('');
      setError(signInErrorText(result.error));
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.form}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {step === 'email' ? 'Welcome to Fina' : 'Enter your code'}
          </Text>
          <Text style={[styles.lead, { color: colors.textMuted }]}>
            {step === 'email'
              ? 'Sign in or create an account. We will send a 6-digit code to your email.'
              : `We sent a 6-digit code to ${address}. It works for 10 minutes.`}
          </Text>

          {step === 'email' ? (
            <Field
              key="email"
              label="Email address"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={() => void sendCode(false)}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              autoFocus
              inputMode="email"
              returnKeyType="next"
              textContentType="emailAddress"
            />
          ) : (
            <Field
              key="code"
              label="6-digit code"
              value={code}
              onChangeText={(text) => {
                const next = cleanCode(text);
                setCode(next);
                if (next.length === 6 && next !== code) void checkCode(next);
              }}
              onSubmitEditing={() => void checkCode(code)}
              autoComplete="one-time-code"
              autoFocus
              inputMode="numeric"
              textContentType="oneTimeCode"
            />
          )}

          <Text
            accessibilityLiveRegion="polite"
            style={[styles.message, { color: error ? colors.negative : colors.positive }]}
          >
            {error ?? (resent ? 'New code sent.' : '')}
          </Text>

          {step === 'email' ? (
            <>
              <Button
                label="Send code"
                busy={busy === 'send'}
                disabled={busy !== null}
                onPress={() => void sendCode(false)}
              />
              {hasGoogle && (
                <>
                  <Text style={[styles.or, { color: colors.textMuted }]}>or</Text>
                  <Button
                    label="Continue with Google"
                    logo={<Image source={googleLogo} style={styles.logo} />}
                    busy={busy === 'google'}
                    disabled={busy !== null}
                    onPress={() => void goToGoogle()}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <Button
                label="Sign in"
                busy={busy === 'check'}
                disabled={busy !== null}
                onPress={() => void checkCode(code)}
              />
              <Button
                quiet
                label="Send a new code"
                busy={busy === 'send'}
                disabled={busy !== null}
                onPress={() => void sendCode(true)}
              />
              <Button
                quiet
                label="Use a different email"
                disabled={busy !== null}
                onPress={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                  setResent(false);
                }}
              />
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: space.lg },
  form: { width: '100%', maxWidth: 400 },
  title: { fontSize: fontSize.xl, fontWeight: '700', marginBottom: space.sm },
  lead: { fontSize: fontSize.md, lineHeight: 24, marginBottom: space.lg },
  or: { fontSize: fontSize.sm, textAlign: 'center', marginVertical: space.md },
  logo: { width: 20, height: 20 },
  message: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginVertical: space.sm },
});
