import type { ConsentItem } from '@fina/api-client';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { consentErrorText } from '../src/consent';
import { ConsentText } from '../src/ConsentText';
import { fontSize, space, useTheme } from '../src/theme';
import { useConsents, useRecordConsents } from '../src/use-consents';

export default function Privacy() {
  const { colors } = useTheme();
  const { data } = useConsents();
  const record = useRecordConsents();
  if (!data) return null;

  const { grievance } = data;
  const saving = record.isPending ? record.variables.decisions[0] : undefined;

  const agreed = (item: ConsentItem) =>
    item.decidedAt === null
      ? ''
      : `Agreed on ${new Date(item.decidedAt).toLocaleDateString('en-IN', { dateStyle: 'long' })}`;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.scroll}
    >
      <View style={styles.column}>
        <Text style={[styles.section, { color: colors.textMuted }]}>Your choices</Text>
        {data.items
          .filter((i) => !i.required)
          .map((item) => (
            <View key={item.purpose} style={[styles.row, { borderColor: colors.border }]}>
              <View style={styles.rowText}>
                <ConsentText item={item} />
              </View>
              <Switch
                accessibilityLabel={item.statement}
                // Moves at once; falls back if saving fails.
                value={saving?.purpose === item.purpose ? saving.granted : item.granted}
                disabled={record.isPending}
                trackColor={{ true: colors.tint, false: colors.border }}
                onValueChange={(granted) => {
                  record.mutate({
                    source: 'settings',
                    decisions: [{ purpose: item.purpose, version: item.version, granted }],
                  });
                }}
              />
            </View>
          ))}
        <Text role="alert" style={[styles.error, { color: colors.negative }]}>
          {record.error ? consentErrorText(record.error) : ''}
        </Text>

        <Text style={[styles.section, { color: colors.textMuted }]}>Needed to use Fina</Text>
        {data.items
          .filter((i) => i.required)
          .map((item) => (
            <View key={item.purpose} style={[styles.item, { borderColor: colors.border }]}>
              <ConsentText item={item} />
              <Text style={[styles.small, { color: colors.textMuted }]}>{agreed(item)}</Text>
            </View>
          ))}

        <Text style={[styles.section, { color: colors.textMuted }]}>Questions and complaints</Text>
        <Text style={[styles.text, { color: colors.text }]}>{grievance.name}</Text>
        <Text
          role="link"
          style={[styles.text, { color: colors.tint }]}
          onPress={() => void Linking.openURL(`mailto:${grievance.email}`)}
        >
          {grievance.email}
        </Text>
        <Text style={[styles.text, { color: colors.textMuted }]}>
          We answer within {String(grievance.responseDays)} days.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { alignItems: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: 560 },
  section: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.md,
  },
  rowText: { flex: 1 },
  item: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: space.md,
    marginBottom: space.md,
  },
  small: { fontSize: fontSize.sm, marginTop: space.xs },
  text: { fontSize: fontSize.md, lineHeight: 24 },
  error: { fontSize: fontSize.sm, lineHeight: 20, minHeight: 20, marginVertical: space.sm },
});
