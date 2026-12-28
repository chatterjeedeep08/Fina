import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
} from 'react-native';
import { fontSize, space, useTheme } from './theme';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** A text-only button for the less important action. */
  quiet?: boolean;
  busy?: boolean;
  disabled?: boolean;
}

export function Button({ label, onPress, quiet = false, busy = false, disabled }: ButtonProps) {
  const { colors } = useTheme();
  const off = busy || disabled === true;
  const color = quiet ? colors.tint : colors.onTint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        !quiet && { backgroundColor: colors.tint },
        { opacity: pressed || off ? 0.6 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.buttonText, { color }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...input }: TextInputProps & { label: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        {...input}
        style={[
          styles.input,
          { color: colors.text, borderColor: focused ? colors.tint : colors.border },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    alignSelf: 'stretch',
  },
  buttonText: { fontSize: fontSize.md, fontWeight: '600' },
  label: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: space.xs },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
    fontSize: fontSize.md,
    alignSelf: 'stretch',
  },
});
