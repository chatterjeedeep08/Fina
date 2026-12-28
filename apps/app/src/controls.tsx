import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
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

interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Draws attention to a box that has to be ticked first. */
  missing?: boolean;
}

export function Checkbox({ label, checked, onChange, missing = false }: CheckboxProps) {
  const { colors } = useTheme();
  const toggle = () => {
    onChange(!checked);
  };
  // react-native-web lets Enter press anything but Space only buttons, and
  // Space is the key for a checkbox.
  const onKeyDown: PressableProps['onKeyDown'] = (event) => {
    if (event.nativeEvent.key !== ' ') return;
    event.preventDefault();
    toggle();
  };
  return (
    <Pressable
      {...(Platform.OS === 'web' && { onKeyDown })}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onPress={toggle}
      style={({ pressed }) => [styles.checkbox, { opacity: pressed ? 0.6 : 1 }]}
    >
      <View
        style={[
          styles.box,
          { borderColor: missing ? colors.negative : checked ? colors.tint : colors.border },
          checked && { backgroundColor: colors.tint },
        ]}
      >
        {checked && <Text style={[styles.tick, { color: colors.onTint }]}>✓</Text>}
      </View>
      <Text style={[styles.checkboxLabel, { color: colors.text }]}>{label}</Text>
    </Pressable>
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
  checkbox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, alignSelf: 'stretch' },
  box: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.sm + space.xs,
  },
  tick: { fontSize: fontSize.md, lineHeight: 20, fontWeight: '700' },
  checkboxLabel: { flex: 1, fontSize: fontSize.md, lineHeight: 22 },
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
