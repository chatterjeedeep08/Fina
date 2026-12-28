import type { Account, Profile } from '@fina/api-client';
import { accountTypes } from '@fina/contracts';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AmountField, Button, Checkbox, Choices, Field } from './controls';
import {
  balanceLabel,
  hasNumber,
  ledgerErrorText,
  oppositeLabel,
  readAccount,
  startAccount,
  typeLabel,
} from './ledger';
import { Problem } from './Page';
import { space } from './theme';
import { useSaveAccount } from './use-ledger';

interface AccountFormProps {
  /** The account to change; a new one without it. */
  account?: Account;
  country: Profile['countries'][number];
  onSaved: (account: Account) => void;
  /** What goes under the save button. */
  footer?: (saving: boolean) => ReactNode;
}

export function AccountForm({ account, country, onSaved, footer }: AccountFormProps) {
  const [form, setForm] = useState(() => startAccount(account));
  const [problem, setProblem] = useState('');
  const save = useSaveAccount(account?.id);
  const { type } = form;
  const opposite = type && oppositeLabel[type];

  function change(next: Partial<typeof form>) {
    setProblem('');
    setForm({ ...form, ...next });
  }

  function submit() {
    const read = readAccount(form, country.currency);
    if ('problem' in read) {
      setProblem(read.problem);
      return;
    }
    save.mutate(read.value, { onSuccess: onSaved });
  }

  return (
    <>
      {!account && (
        <Choices
          label="What kind of account is it?"
          options={accountTypes.map((value) => ({ value, label: typeLabel[value] }))}
          value={type}
          onChange={(value) => {
            change({ type: value });
          }}
        />
      )}
      {type && (
        <>
          <View>
            <Field
              label="Name"
              hint="Whatever you call it, like HDFC savings."
              value={form.name}
              maxLength={60}
              onChangeText={(name) => {
                change({ name });
              }}
            />
          </View>
          {hasNumber(type) && (
            <View>
              <Field
                label="Last 4 digits (optional)"
                hint="Helps tell accounts apart. Never enter the full number."
                value={form.last4}
                inputMode="numeric"
                autoComplete="off"
                onChangeText={(text) => {
                  change({ last4: text.replace(/\D/g, '').slice(0, 4) });
                }}
              />
            </View>
          )}
          <View>
            <Field
              label="Start date"
              hint="Day, month, year. Fina counts transactions from this day on."
              value={form.openingDay}
              placeholder="DD/MM/YYYY"
              autoComplete="off"
              onChangeText={(openingDay) => {
                change({ openingDay });
              }}
            />
          </View>
          <View style={styles.amount}>
            <View>
              <AmountField
                label={balanceLabel[type]}
                hint="At the start of that day, before any of its transactions."
                value={form.amount}
                currency={country.currency}
                locale={country.locale}
                onChange={(amount) => {
                  change({ amount });
                }}
              />
            </View>
            {opposite && (
              <Checkbox
                label={opposite}
                checked={form.opposite}
                onChange={(checked) => {
                  change({ opposite: checked });
                }}
              />
            )}
          </View>
        </>
      )}
      <View>
        <Problem text={problem || (save.error ? ledgerErrorText(save.error) : '')} />
        <Button
          label={account ? 'Save' : 'Add account'}
          busy={save.isPending}
          disabled={!type}
          onPress={submit}
        />
        {footer?.(save.isPending)}
      </View>
    </>
  );
}

const styles = StyleSheet.create({ amount: { gap: space.sm } });
