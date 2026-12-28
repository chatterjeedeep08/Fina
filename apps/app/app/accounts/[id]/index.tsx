import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../src/controls';
import { showDay } from '../../../src/day';
import { accountTitle, balanceText, hasNumber, typeLabel } from '../../../src/ledger';
import { Loading } from '../../../src/Page';
import { fontSize, space, useTheme } from '../../../src/theme';
import { TransactionList } from '../../../src/TransactionList';
import { useAccounts, useCountry, useImports, useTransactions } from '../../../src/use-ledger';

export default function AccountDetail() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const accounts = useAccounts();
  const list = useTransactions({ accountId: id });
  const imports = useImports(id);
  if (!accounts.data || !country) {
    return <Loading failed={accounts.isError} onRetry={() => void accounts.refetch()} />;
  }
  const account = accounts.data.accounts.find((a) => a.id === id);
  // Deleted, or an address that was never an account. A new one may still be on its way.
  if (!account) {
    return accounts.isFetching ? (
      <Loading failed={false} onRetry={() => undefined} />
    ) : (
      <Redirect href="/money" />
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: accountTitle(account) }} />
      <TransactionList
        list={list}
        locale={country.locale}
        empty="No transactions yet."
        header={
          <View style={styles.header}>
            <View>
              <Text style={[styles.small, { color: colors.textMuted }]}>
                {typeLabel[account.type]}
              </Text>
              <Text role="heading" style={[styles.balance, { color: colors.text }]}>
                {balanceText(account, country.locale)}
              </Text>
              <Text style={[styles.small, { color: colors.textMuted }]}>
                Counting from {showDay(account.openingDate, country.locale)}
              </Text>
            </View>
            <Button
              label="Add a transaction"
              onPress={() => {
                router.push({ pathname: '/transactions/new', params: { accountId: id } });
              }}
            />
            {hasNumber(account.type) && (
              <Button
                quiet
                label="Import a statement"
                onPress={() => {
                  router.push({ pathname: '/accounts/[id]/import', params: { id } });
                }}
              />
            )}
            {imports.data !== undefined && imports.data.imports.length > 0 && (
              <Button
                quiet
                label="Imported statements"
                onPress={() => {
                  router.push({ pathname: '/accounts/[id]/imports', params: { id } });
                }}
              />
            )}
            <Button
              quiet
              label="Edit account"
              onPress={() => {
                router.push({ pathname: '/accounts/[id]/edit', params: { id } });
              }}
            />
          </View>
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.sm },
  balance: { fontSize: fontSize.xl, fontWeight: '700', marginVertical: space.xs },
  small: { fontSize: fontSize.sm },
});
