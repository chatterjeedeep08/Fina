import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CategoryChips } from '../../src/CategoryChips';
import { AmountField, Button, Choices, Field, SettingRow } from '../../src/controls';
import { accountTitle, categoryText, noFilters, readFilters, type Filters } from '../../src/ledger';
import { Loading, Problem } from '../../src/Page';
import { space } from '../../src/theme';
import { TransactionList } from '../../src/TransactionList';
import { useAccounts, useCountry, useTransactions } from '../../src/use-ledger';

/** Long enough that a search is not sent for every letter. */
const TYPING_PAUSE_MS = 300;

export default function Transactions() {
  const country = useCountry();
  const accounts = useAccounts();

  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
    }, TYPING_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [typed]);

  // "none" when opened to sort the ones without a category.
  const unsorted = useLocalSearchParams<{ category?: string }>().category === 'none';
  const start = unsorted ? { category: 'none' as const } : {};

  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [form, setForm] = useState({ ...noFilters, ...start });
  const [problem, setProblem] = useState('');
  const [filters, setFilters] = useState<Filters>(start);
  const count = Object.keys(filters).length;

  const list = useTransactions({ ...filters, ...(search && { search }) });

  if (!accounts.data || !country) {
    return <Loading failed={accounts.isError} onRetry={() => void accounts.refetch()} />;
  }
  const { currency, locale } = country;

  function change(next: Partial<typeof form>) {
    setProblem('');
    setForm({ ...form, ...next });
  }

  function apply() {
    const read = readFilters(form, currency);
    if ('problem' in read) {
      setProblem(read.problem);
      return;
    }
    setFilters(read.value);
    setOpen(false);
  }

  function clear() {
    setForm(noFilters);
    setProblem('');
    setFilters({});
    setOpen(false);
  }

  const header = (
    <View style={styles.header}>
      <View>
        <Field
          label="Search"
          value={typed}
          placeholder="Description or notes"
          inputMode="search"
          autoComplete="off"
          maxLength={200}
          onChangeText={setTyped}
        />
      </View>
      {open ? (
        <>
          <Choices
            label="Account"
            options={[
              { value: '', label: 'All accounts' },
              ...accounts.data.accounts.map((a) => ({ value: a.id, label: accountTitle(a) })),
            ]}
            value={form.accountId ?? ''}
            onChange={(id) => {
              change({ accountId: id || null });
            }}
          />
          {picking ? (
            <CategoryChips
              value={form.category ?? 'all'}
              extra={[
                { id: 'all', label: 'All categories' },
                { id: 'none', label: categoryText(null) },
              ]}
              onChange={(category) => {
                change({ category: category === 'all' ? null : category });
                setPicking(false);
              }}
            />
          ) : (
            <SettingRow
              label="Category"
              value={
                form.category === null
                  ? 'All categories'
                  : categoryText(form.category === 'none' ? null : form.category)
              }
              onChange={() => {
                setPicking(true);
              }}
            />
          )}
          <View style={styles.pair}>
            <View style={styles.half}>
              <Field
                label="From date"
                value={form.from}
                placeholder="DD/MM/YYYY"
                autoComplete="off"
                onChangeText={(from) => {
                  change({ from });
                }}
              />
            </View>
            <View style={styles.half}>
              <Field
                label="To date"
                value={form.to}
                placeholder="DD/MM/YYYY"
                autoComplete="off"
                onChangeText={(to) => {
                  change({ to });
                }}
              />
            </View>
          </View>
          <View style={styles.pair}>
            <View style={styles.half}>
              <AmountField
                label="Lowest amount"
                value={form.min}
                currency={currency}
                locale={locale}
                onChange={(min) => {
                  change({ min });
                }}
              />
            </View>
            <View style={styles.half}>
              <AmountField
                label="Highest amount"
                value={form.max}
                currency={currency}
                locale={locale}
                onChange={(max) => {
                  change({ max });
                }}
              />
            </View>
          </View>
          <View>
            <Problem text={problem} />
            <Button label="Show transactions" onPress={apply} />
            <Button quiet label="Clear filters" onPress={clear} />
          </View>
        </>
      ) : (
        <Button
          quiet
          label={count === 0 ? 'Filter' : `Filter (${String(count)} on)`}
          onPress={() => {
            setOpen(true);
          }}
        />
      )}
    </View>
  );

  return (
    <TransactionList
      list={list}
      accounts={accounts.data.accounts}
      locale={locale}
      header={header}
      sorting={filters.category === 'none'}
      empty={
        filters.category === 'none' && count === 1 && !search
          ? 'Every transaction has a category.'
          : count > 0 || search
            ? 'Nothing matches.'
            : 'No transactions yet.'
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: space.md },
  pair: { flexDirection: 'row', gap: space.md },
  half: { flex: 1 },
});
