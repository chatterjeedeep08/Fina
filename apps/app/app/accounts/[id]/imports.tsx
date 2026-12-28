import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { DeleteButton } from '../../../src/controls';
import { showDay, today } from '../../../src/day';
import { Loading, Page, Problem } from '../../../src/Page';
import { importErrorText, transactionCount } from '../../../src/statement';
import { fontSize, space, useTheme } from '../../../src/theme';
import { useCountry, useImports, useUndoImport } from '../../../src/use-ledger';

export default function ImportedStatements() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const { data, isError, refetch } = useImports(id);
  const undo = useUndoImport();
  if (!data || !country) return <Loading failed={isError} onRetry={() => void refetch()} />;
  return (
    <Page>
      {data.imports.length === 0 && (
        <Text style={[styles.name, { color: colors.text }]}>No imported statements.</Text>
      )}
      {data.imports.map((i) => (
        <View key={i.id} style={[styles.item, { borderColor: colors.border }]}>
          <Text style={[styles.name, { color: colors.text }]}>{i.fileName}</Text>
          <Text style={[styles.small, { color: colors.textMuted }]}>
            {transactionCount(i.count)}, imported{' '}
            {showDay(today(0, new Date(i.importedAt)), country.locale)}
          </Text>
          <DeleteButton
            label="Undo this import"
            question="This removes the transactions it added, with any changes you made to them."
            busy={undo.isPending && undo.variables === i.id}
            disabled={undo.isPending}
            onDelete={() => {
              undo.mutate(i.id);
            }}
          />
        </View>
      ))}
      <Problem text={undo.error ? importErrorText(undo.error) : ''} />
    </Page>
  );
}

const styles = StyleSheet.create({
  item: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: space.sm, gap: space.xs },
  name: { fontSize: fontSize.md, fontWeight: '600' },
  small: { fontSize: fontSize.sm },
});
