import type { StatementLayout } from '@fina/api-client';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Choices } from './controls';
import { columnName } from './statement';
import { fontSize, space, useTheme } from './theme';

/** Stands for "none" among the choices, where column numbers start at 0. */
const NONE = -1;

interface ColumnPickerProps {
  label: string;
  hint?: string;
  columns: StatementLayout['columns'];
  value: number | null;
  onChange: (index: number | null) => void;
  /** What to call leaving it out, where that is allowed. */
  none?: string;
}

/** Which column of the file holds something. Shows the choice, and the others when pressed. */
export function ColumnPicker({ label, hint, columns, value, onChange, none }: ColumnPickerProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(value === null && none === undefined);
  const chosen = columns.find((c) => c.index === value);

  if (open) {
    return (
      <Choices
        label={label}
        {...(hint !== undefined && { hint })}
        options={[
          ...(none === undefined ? [] : [{ value: NONE, label: none }]),
          ...columns.map((c) => ({
            value: c.index,
            label: columnName(c),
            ...(c.examples.length > 0 && { hint: c.examples.join(' · ') }),
          })),
        ]}
        value={value ?? (none === undefined ? null : NONE)}
        onChange={(index) => {
          onChange(index === NONE ? null : index);
          setOpen(false);
        }}
      />
    );
  }
  const name = chosen ? columnName(chosen) : (none ?? 'Not chosen');
  const example = chosen?.examples[0];
  return (
    <Pressable
      role="button"
      aria-label={`${label}: ${name}. Change`}
      onPress={() => {
        setOpen(true);
      }}
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.border, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <View style={styles.text}>
        <Text style={[styles.small, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        {example !== undefined && (
          <Text numberOfLines={1} style={[styles.small, { color: colors.textMuted }]}>
            {example}
          </Text>
        )}
      </View>
      <Text style={[styles.change, { color: colors.tint }]}>Change</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + space.xs,
  },
  text: { flex: 1, gap: 2 },
  small: { fontSize: fontSize.sm },
  name: { fontSize: fontSize.md, fontWeight: '600' },
  change: { fontSize: fontSize.sm, fontWeight: '600' },
});
