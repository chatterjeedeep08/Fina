import type { Account, Profile, Transaction } from '@fina/api-client';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmountField, Button, Choices, Field } from './controls';
import { dayToText, today } from './day';
import {
  accountTitle,
  directionHint,
  ledgerErrorText,
  newTransaction,
  readTransaction,
  startTransaction,
} from './ledger';
import { Problem } from './Page';
import { useSaveTransaction } from './use-ledger';

interface TransactionFormProps {
  /** The transaction to change; a new one without it. */
  transaction?: Transaction;
  accounts: Account[];
  /** The account a new transaction starts in. */
  accountId?: string | undefined;
  country: Profile['countries'][number];
  onSaved: () => void;
  /** What goes under the save button. */
  footer?: (saving: boolean) => ReactNode;
}

export function TransactionForm({
  transaction,
  accounts,
  accountId,
  country,
  onSaved,
  footer,
}: TransactionFormProps) {
  const [form, setForm] = useState(() =>
    transaction ? startTransaction(transaction) : newTransaction(accounts, accountId),
  );
  const [problem, setProblem] = useState('');
  const save = useSaveTransaction(transaction?.id);
  const account = accounts.find((a) => a.id === form.accountId);
  const hints = directionHint[account?.type ?? 'bank'];

  function change(next: Partial<typeof form>) {
    setProblem('');
    setForm({ ...form, ...next });
  }

  function submit() {
    const read = readTransaction(form, accounts, country.locale, transaction);
    if ('problem' in read) {
      setProblem(read.problem);
      return;
    }
    save.mutate(read.value, { onSuccess: onSaved });
  }

  return (
    <>
      {accounts.length > 1 && (
        <Choices
          label="Account"
          options={accounts.map((a) => ({ value: a.id, label: accountTitle(a) }))}
          value={form.accountId}
          onChange={(id) => {
            change({ accountId: id });
          }}
        />
      )}
      <Choices
        label="Which way did the money go?"
        options={[
          { value: 'out', label: 'Money out', hint: hints.out },
          { value: 'in', label: 'Money in', hint: hints.in },
        ]}
        value={form.direction}
        onChange={(direction) => {
          change({ direction });
        }}
      />
      <View>
        <AmountField
          label="Amount"
          value={form.amount}
          currency={country.currency}
          locale={country.locale}
          onChange={(amount) => {
            change({ amount });
          }}
        />
      </View>
      <View>
        <Field
          label="What was it for?"
          value={form.description}
          maxLength={200}
          onChangeText={(description) => {
            change({ description });
          }}
        />
      </View>
      <View>
        <Field
          label="Date"
          hint="Day, month, year."
          value={form.day}
          placeholder="DD/MM/YYYY"
          autoComplete="off"
          onChangeText={(day) => {
            change({ day });
          }}
        />
        <View style={styles.days}>
          {(['Today', 'Yesterday'] as const).map((label, back) => (
            <View key={label} style={styles.day}>
              <Button
                quiet
                label={label}
                onPress={() => {
                  change({ day: dayToText(today(-back)) });
                }}
              />
            </View>
          ))}
        </View>
      </View>
      <View>
        <Field
          label="Notes (optional)"
          value={form.notes}
          maxLength={1000}
          multiline
          onChangeText={(notes) => {
            change({ notes });
          }}
        />
      </View>
      <View>
        <Problem text={problem || (save.error ? ledgerErrorText(save.error) : '')} />
        <Button
          label={transaction ? 'Save' : 'Add transaction'}
          busy={save.isPending}
          onPress={submit}
        />
        {footer?.(save.isPending)}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row' },
  day: { flex: 1 },
});
