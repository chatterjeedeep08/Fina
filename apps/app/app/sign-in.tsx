import type { SendCodeResult } from '@fina/contracts';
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
import {
  cleanCode,
  closesCode,
  googleReturnText,
  inMinutes,
  looksLikeEmail,
  signInErrorText,
  type SignInError,
} from '../src/sign-in';
import { fontSize, space, useTheme } from '../src/theme';
import { useCountdown } from '../src/use-countdown';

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
  const [wrongTries, setWrongTries] = useState(0);
  // The code is used up: only a new one helps.
  const [closed, setClosed] = useState(false);
  const [sendWait, startSendWait] = useCountdown();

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
      .catch(() => ({ data: null, error: {} }));
    setBusy(null);
    if (result.error) {
      const failure: SignInError = result.error;
      if (again && failure.code === 'TOO_MANY_CODES') {
        // The line under the greyed-out button says how long to wait.
        startSendWait(failure.retryAfterSeconds ?? 900);
        return;
      }
      setError(signInErrorText(failure));
      return;
    }
    const sent: SendCodeResult | null = result.data;
    startSendWait(sent?.nextSendInSeconds ?? 0);
    setWrongTries(0);
    setClosed(false);
    setCode('');
    setResent(again);
    setStep('code');
  }

  async function checkCode(value: string) {
    if (busy || closed) return;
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
      const failure: SignInError = result.error;
      const wrong = failure.code === 'INVALID_OTP' ? wrongTries + 1 : wrongTries;
      setCode('');
      setWrongTries(wrong);
      if (closesCode(failure, wrong)) setClosed(true);
      else setError(signInErrorText(failure));
    }
  }

  const problem = error ?? (closed ? signInErrorText({ code: 'TOO_MANY_ATTEMPTS' }) : null);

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
              editable={!closed}
              autoComplete="one-time-code"
              autoFocus
              inputMode="numeric"
              textContentType="oneTimeCode"
            />
          )}

          <Text
            accessibilityLiveRegion="polite"
            style={[styles.message, { color: problem ? colors.negative : colors.positive }]}
          >
            {problem ?? (resent ? 'New code sent.' : '')}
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
                disabled={busy !== null || closed}
                onPress={() => void checkCode(code)}
              />
              <Button
                quiet
                label="Send a new code"
                busy={busy === 'send'}
                disabled={busy !== null || sendWait > 0}
                onPress={() => void sendCode(true)}
              />
              {sendWait > 0 && (
                <Text style={[styles.wait, { color: colors.textMuted }]}>
                  {`You can send another code in ${inMinutes(sendWait)}.`}
                </Text>
              )}
              <Button
                quiet
                label="Use a different email"
                disabled={busy !== null}
                onPress={() => {
                  setStep('email');
                  setClosed(false);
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
  wait: { fontSize: fontSize.sm, lineHeight: 20, textAlign: 'center' },
  logo: { width: 20, height: 20 },
  message: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginVertical: space.sm },
});
