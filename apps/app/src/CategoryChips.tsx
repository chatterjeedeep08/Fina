import { categoryGroups, type CategoryId } from '@fina/domain';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fontSize, space, useTheme } from './theme';

interface CategoryChipsProps<Extra extends string> {
  value: CategoryId | NoInfer<Extra> | null;
  onChange: (category: CategoryId | NoInfer<Extra>) => void;
  /** Choices before the categories. */
  extra?: readonly { id: Extra; label: string }[];
  /** Puts income at the end, for money that went out. */
  incomeLast?: boolean;
  disabled?: boolean;
}

/** Every category under its group, each one a tap away. */
export function CategoryChips<Extra extends string = never>({
  value,
  onChange,
  extra = [],
  incomeLast = false,
  disabled = false,
}: CategoryChipsProps<Extra>) {
  const { colors } = useTheme();
  const [income, ...rest] = categoryGroups;
  const groups = incomeLast ? [...rest, income] : [income, ...rest];

  const chip = ({ id, label }: { id: CategoryId | Extra; label: string }) => {
    const chosen = id === value;
    return (
      <Pressable
        key={id}
        role="button"
        aria-pressed={chosen}
        aria-label={label}
        disabled={disabled}
        onPress={() => {
          onChange(id);
        }}
        style={({ pressed }) => [
          styles.chip,
          {
            borderColor: chosen ? colors.tint : colors.border,
            backgroundColor: chosen ? colors.tint : colors.background,
            opacity: pressed || disabled ? 0.6 : 1,
          },
        ]}
      >
        <Text style={[styles.text, { color: chosen ? colors.onTint : colors.text }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.groups}>
      {extra.length > 0 && <View style={styles.chips}>{extra.map(chip)}</View>}
      {groups.map(({ label, categories }) => (
        <View key={label} style={styles.group}>
          <Text role="heading" style={[styles.label, { color: colors.textMuted }]}>
            {label}
          </Text>
          <View style={styles.chips}>{categories.map(chip)}</View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: space.md },
  group: { gap: space.sm },
  label: { fontSize: fontSize.sm, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: space.md,
  },
  text: { fontSize: fontSize.md },
});
