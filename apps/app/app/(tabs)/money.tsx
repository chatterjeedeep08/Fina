import { formatMoney } from '@fina/domain';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../src/controls';
import { accountTitle, balanceText, totalOf, typeLabel, unsortedText } from '../../src/ledger';
import { Loading, Page } from '../../src/Page';
import { fontSize, space, useTheme } from '../../src/theme';
import { useAccounts, useCountry, useUnsorted } from '../../src/use-ledger';

const add = () => {
  router.push('/accounts/new');
};

export default function Money() {
  const { colors } = useTheme();
  const country = useCountry();
  const { data, isError, refetch } = useAccounts();
  const unsorted = useUnsorted().data ?? 0;
  if (!data || !country) return <Loading failed={isError} onRetry={() => void refetch()} />;
  const { accounts } = data;

  if (accounts.length === 0) {
    return (
      <Page>
        <Text role="heading" style={[styles.title, { color: colors.text }]}>
          Add your first account
        </Text>
        <Text style={[styles.lead, { color: colors.textMuted }]}>
          Start with the bank account you use most. Then add what you spend and receive, and Fina
          keeps the balance.
        </Text>
        <Button label="Add an account" onPress={add} />
      </Page>
    );
  }

  return (
    <Page>
      <View>
        <Text style={[styles.small, { color: colors.textMuted }]}>
          What you have, less what you owe
        </Text>
        <Text style={[styles.title, { color: colors.text }]}>
          {formatMoney(totalOf(accounts, country.currency), country.locale)}
        </Text>
      </View>
      <View>
        {accounts.map((account) => {
          const balance = balanceText(account, country.locale);
          return (
            <Pressable
              key={account.id}
              role="button"
              aria-label={`${accountTitle(account)}. ${typeLabel[account.type]}. ${balance}`}
              onPress={() => {
                router.push({ pathname: '/accounts/[id]', params: { id: account.id } });
              }}
              style={({ pressed }) => [
                styles.row,
                { borderColor: colors.border, opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <View style={styles.rowText}>
                <Text style={[styles.name, { color: colors.text }]}>{accountTitle(account)}</Text>
                <Text style={[styles.small, { color: colors.textMuted }]}>
                  {typeLabel[account.type]}
                </Text>
              </View>
              <Text style={[styles.balance, { color: colors.text }]}>{balance}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.actions}>
        <Button
          label="Add a transaction"
          onPress={() => {
            router.push('/transactions/new');
          }}
        />
        {unsorted > 0 && (
          <Button
            quiet
            label={unsortedText(unsorted)}
            onPress={() => {
              router.push({ pathname: '/transactions', params: { category: 'none' } });
            }}
          />
        )}
        <Button
          quiet
          label="See all transactions"
          onPress={() => {
            router.push('/transactions');
          }}
        />
        <Button quiet label="Add an account" onPress={add} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.xl, fontWeight: '700' },
  lead: { fontSize: fontSize.md, lineHeight: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.md,
  },
  rowText: { flex: 1, gap: space.xs },
  name: { fontSize: fontSize.md, fontWeight: '600' },
  small: { fontSize: fontSize.sm },
  balance: { fontSize: fontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  actions: { gap: space.sm },
});
