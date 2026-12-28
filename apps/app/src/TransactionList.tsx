import type { Account } from '@fina/api-client';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './controls';
import { showDay } from './day';
import { accountTitle, amountText, byDay, categoryText } from './ledger';
import { Problem } from './Page';
import { fontSize, space, useTheme } from './theme';
import type { useTransactions } from './use-ledger';

interface TransactionListProps {
  list: ReturnType<typeof useTransactions>;
  /** Names the account on each row. Left out when they are all from one. */
  accounts?: Account[] | undefined;
  locale: string;
  header: ReactElement;
  /** Shown when there is nothing to list. */
  empty: string;
  /** Rows open the choice of category instead of the whole transaction. */
  sorting?: boolean;
}

/** Transactions under a heading for each day, with more fetched on request. */
export function TransactionList({
  list,
  accounts,
  locale,
  header,
  empty,
  sorting = false,
}: TransactionListProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const sections = byDay(list.data?.pages.flatMap((p) => p.transactions) ?? []);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(t) => t.id}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.lg }]}
      ListHeaderComponent={header}
      renderSectionHeader={({ section }) => (
        <Text role="heading" style={[styles.day, { color: colors.textMuted }]}>
          {showDay(section.day, locale)}
        </Text>
      )}
      renderItem={({ item }) => {
        const account = accounts?.find((a) => a.id === item.accountId);
        const small = [categoryText(item.category), account && accountTitle(account), item.notes]
          .filter(Boolean)
          .join(' · ');
        const amount = amountText(item.amount, locale);
        return (
          <Pressable
            role="button"
            aria-label={[item.description, amount, small].join('. ')}
            onPress={() => {
              router.push({
                pathname: sorting ? '/transactions/[id]/category' : '/transactions/[id]',
                params: { id: item.id },
              });
            }}
            style={({ pressed }) => [
              styles.row,
              { borderColor: colors.border, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.text, { color: colors.text }]}>{item.description}</Text>
              <Text numberOfLines={1} style={[styles.small, { color: colors.textMuted }]}>
                {small}
              </Text>
            </View>
            <Text
              style={[
                styles.amount,
                { color: amount.startsWith('+') ? colors.positive : colors.text },
              ]}
            >
              {amount}
            </Text>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        list.isPending ? (
          <ActivityIndicator accessibilityLabel="Loading" color={colors.tint} />
        ) : list.isError ? (
          <></>
        ) : (
          <Text style={[styles.empty, { color: colors.textMuted }]}>{empty}</Text>
        )
      }
      ListFooterComponent={
        <View style={styles.footer}>
          {list.isError ? (
            <>
              <Problem text="Could not load transactions. Check your connection." />
              <Button
                quiet
                label="Try again"
                busy={list.isFetching}
                onPress={() =>
                  void (list.isFetchNextPageError ? list.fetchNextPage() : list.refetch())
                }
              />
            </>
          ) : (
            list.hasNextPage && (
              <Button
                quiet
                label="Show older"
                busy={list.isFetchingNextPage}
                onPress={() => void list.fetchNextPage()}
              />
            )
          )}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 560 + 2 * space.lg, alignSelf: 'center', padding: space.lg },
  day: { fontSize: fontSize.sm, fontWeight: '600', marginTop: space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.sm,
  },
  rowText: { flex: 1, gap: space.xs },
  text: { fontSize: fontSize.md },
  small: { fontSize: fontSize.sm },
  amount: { fontSize: fontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  empty: { fontSize: fontSize.md, lineHeight: 24, marginTop: space.lg },
  footer: { marginTop: space.md },
});
