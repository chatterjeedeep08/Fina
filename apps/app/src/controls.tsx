import {
  amountAfterEdit,
  cleanAmount,
  currencySymbol,
  groupAmount,
  type CurrencyCode,
} from '@fina/domain';
import { type ReactNode, useState } from 'react';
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
  /** For deleting something. */
  danger?: boolean;
  /** A bordered button in the page's own colours, with a logo before the label. */
  logo?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
}

export function Button({
  label,
  onPress,
  quiet = false,
  danger = false,
  logo,
  busy = false,
  disabled,
}: ButtonProps) {
  const { colors } = useTheme();
  const off = busy || disabled === true;
  const tint = danger ? colors.negative : colors.tint;
  const color = logo
    ? colors.text
    : quiet
      ? disabled === true
        ? colors.textMuted
        : tint
      : colors.onTint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        logo ? { borderWidth: 1, borderColor: colors.border } : !quiet && { backgroundColor: tint },
        { opacity: pressed || off ? 0.6 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <View style={styles.buttonRow}>
          {logo}
          <Text style={[styles.buttonText, { color }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  /** Shown inside the field before the text, e.g. a currency symbol. */
  prefix?: string;
}

export function Field({ label, hint, prefix, onFocus, onBlur, ...input }: FieldProps) {
  const { colors } = useTheme();
  const [hasFocus, setHasFocus] = useState(false);
  const locked = input.editable === false;
  const focused = hasFocus && !locked;
  return (
    <>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {hint !== undefined && <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>}
      <View
        style={[
          styles.inputBox,
          { borderColor: focused ? colors.tint : colors.border },
          focused && { outlineColor: colors.tint, outlineWidth: 1, outlineStyle: 'solid' },
          locked && { backgroundColor: colors.surface, opacity: 0.6 },
        ]}
      >
        {prefix !== undefined && (
          <Text style={[styles.prefix, { color: colors.textMuted }]}>{prefix}</Text>
        )}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={colors.textMuted}
          onFocus={(event) => {
            setHasFocus(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setHasFocus(false);
            onBlur?.(event);
          }}
          {...input}
          style={[styles.input, input.multiline && styles.multiline, { color: colors.text }]}
        />
      </View>
    </>
  );
}

interface AmountFieldProps {
  label: string;
  hint?: string;
  /** A plain decimal string such as "123456.5"; empty when nothing is entered. */
  value: string;
  onChange: (plain: string) => void;
  currency: CurrencyCode;
  locale: string;
}

/** A money field that groups digits as they are typed: 123456 shows as 1,23,456. */
export function AmountField({ value, onChange, currency, locale, ...field }: AmountFieldProps) {
  const [shown, setShown] = useState(() => groupAmount(value, locale));
  return (
    <Field
      {...field}
      prefix={currencySymbol(currency, locale)}
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onChangeText={(text) => {
        setShown(amountAfterEdit(shown, text, currency, locale));
        onChange(cleanAmount(text, currency, locale));
      }}
      onBlur={() => {
        setShown(groupAmount(value, locale));
      }}
    />
  );
}

interface DeleteButtonProps {
  label: string;
  /** What will be lost, asked before anything happens. */
  question: string;
  busy: boolean;
  disabled?: boolean;
  onDelete: () => void;
}

/** Asks in the page before deleting. React Native's own dialog does not exist on web. */
export function DeleteButton({ label, question, busy, disabled, onDelete }: DeleteButtonProps) {
  const { colors } = useTheme();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        quiet
        danger
        label={label}
        disabled={disabled === true}
        onPress={() => {
          setAsking(true);
        }}
      />
    );
  }
  return (
    <View style={[styles.confirm, { borderColor: colors.negative }]}>
      <Text role="alert" style={[styles.question, { color: colors.text }]}>
        {question}
      </Text>
      <Button danger label={label} busy={busy} onPress={onDelete} />
      <Button
        quiet
        label="Keep it"
        disabled={busy}
        onPress={() => {
          setAsking(false);
        }}
      />
    </View>
  );
}

/**
 * react-native-web lets Enter press anything but Space only buttons, and Space
 * is the key for checkboxes and radio buttons.
 */
function pressOnSpace(press: () => void): Pick<PressableProps, 'onKeyDown'> {
  if (Platform.OS !== 'web') return {};
  return {
    onKeyDown: (event) => {
      if (event.nativeEvent.key !== ' ') return;
      event.preventDefault();
      press();
    },
  };
}

interface ChoicesProps<T> {
  label: string;
  hint?: string;
  options: readonly { value: T; label: string; hint?: string }[];
  /** Null until something is chosen. */
  value: T | null;
  onChange: (value: T) => void;
}

/** One question with a short list of answers, of which one can be chosen. */
export function Choices<T extends string | number | boolean>({
  label,
  hint,
  options,
  value,
  onChange,
}: ChoicesProps<T>) {
  const { colors } = useTheme();
  return (
    <View role="radiogroup" aria-label={label}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {hint !== undefined && <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>}
      <View style={styles.choices}>
        {options.map((option) => {
          const chosen = option.value === value;
          const choose = () => {
            onChange(option.value);
          };
          return (
            <Pressable
              key={String(option.value)}
              {...pressOnSpace(choose)}
              role="radio"
              aria-checked={chosen}
              aria-label={option.hint ? `${option.label}. ${option.hint}` : option.label}
              onPress={choose}
              style={({ pressed }) => [
                styles.choice,
                { borderColor: chosen ? colors.tint : colors.border },
                chosen && { backgroundColor: colors.surface },
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <View style={[styles.radio, { borderColor: chosen ? colors.tint : colors.border }]}>
                {chosen && <View style={[styles.radioDot, { backgroundColor: colors.tint }]} />}
              </View>
              <View style={styles.choiceText}>
                <Text style={[styles.choiceLabel, { color: colors.text }]}>{option.label}</Text>
                {option.hint !== undefined && (
                  <Text style={[styles.choiceHint, { color: colors.textMuted }]}>
                    {option.hint}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface SettingRowProps {
  label: string;
  value: string;
  /** A line under the value. */
  note?: string;
  onChange: () => void;
}

/** Something already chosen, which opens the other choices when pressed. */
export function SettingRow({ label, value, note, onChange }: SettingRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="button"
      aria-label={`${label}: ${value}. Change`}
      onPress={onChange}
      style={({ pressed }) => [
        styles.setting,
        { borderColor: colors.border, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View style={styles.settingText}>
        <Text style={[styles.settingSmall, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[styles.settingValue, { color: colors.text }]}>{value}</Text>
        {note !== undefined && (
          <Text numberOfLines={1} style={[styles.settingSmall, { color: colors.textMuted }]}>
            {note}
          </Text>
        )}
      </View>
      <Text style={[styles.settingChange, { color: colors.tint }]}>Change</Text>
    </Pressable>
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
  return (
    <Pressable
      {...pressOnSpace(toggle)}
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

/** The box around a field shows focus. Browsers ignore the width unless the style is set too. */
const noOutline = { outlineWidth: 0, outlineStyle: 'solid' } as const;

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    alignSelf: 'stretch',
  },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  buttonText: { fontSize: fontSize.md, fontWeight: '600' },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + space.xs,
  },
  settingText: { flex: 1, gap: 2 },
  settingSmall: { fontSize: fontSize.sm },
  settingValue: { fontSize: fontSize.md, fontWeight: '600' },
  settingChange: { fontSize: fontSize.sm, fontWeight: '600' },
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
  confirm: {
    borderWidth: 1,
    borderRadius: 10,
    padding: space.md,
    gap: space.sm,
    marginTop: space.md,
  },
  question: { fontSize: fontSize.md, lineHeight: 24 },
  label: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: space.xs },
  hint: { fontSize: fontSize.sm, lineHeight: 18, marginBottom: space.sm },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
  },
  prefix: { fontSize: fontSize.md, marginRight: space.sm },
  input: { flex: 1, minWidth: 0, minHeight: 46, fontSize: fontSize.md, ...noOutline },
  multiline: { paddingVertical: space.sm + space.xs },
  choices: { gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  radio: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.sm + space.xs,
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  choiceText: { flex: 1 },
  choiceLabel: { fontSize: fontSize.md, lineHeight: 22 },
  choiceHint: { fontSize: fontSize.sm, lineHeight: 18 },
});
