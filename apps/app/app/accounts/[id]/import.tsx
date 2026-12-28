import type {
  Account,
  Import,
  StatementColumns,
  StatementLayout,
  StatementReview,
} from '@fina/api-client';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ColumnPicker } from '../../../src/ColumnPicker';
import { Button, Checkbox, Choices, DeleteButton, Field } from '../../../src/controls';
import { showDay } from '../../../src/day';
import { accountTitle, amountText, isDebt, unsortedText } from '../../../src/ledger';
import { Loading, Page, Problem } from '../../../src/Page';
import { pickFile, type PickedFile } from '../../../src/pick-file';
import {
  importErrorText,
  needsPassword,
  period,
  readColumns,
  reviewNotes,
  startColumns,
  tooBig,
  transactionCount,
  unreadReason,
  type ColumnsForm,
} from '../../../src/statement';
import { fontSize, space, useTheme } from '../../../src/theme';
import {
  useAccounts,
  useCountry,
  useImportStatement,
  useReadLayout,
  useReviewStatement,
  useUndoImport,
  useUnsorted,
} from '../../../src/use-ledger';

export default function ImportStatement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const country = useCountry();
  const { data, isError, refetch } = useAccounts();
  if (!data || !country) return <Loading failed={isError} onRetry={() => void refetch()} />;
  const account = data.accounts.find((a) => a.id === id);
  if (!account) return <Redirect href="/money" />;
  return <Steps account={account} locale={country.locale} />;
}

type Step =
  | { at: 'file' }
  | { at: 'password' }
  | { at: 'columns' }
  | { at: 'review'; columns: StatementColumns; review: StatementReview }
  | { at: 'done'; added: Import };

function Steps({ account, locale }: { account: Account; locale: string }) {
  const [step, setStep] = useState<Step>({ at: 'file' });
  const [file, setFile] = useState<PickedFile>();
  const [password, setPassword] = useState('');
  const [layout, setLayout] = useState<StatementLayout>();
  const [form, setForm] = useState<ColumnsForm>();
  const [includeMatches, setIncludeMatches] = useState(false);
  const [problem, setProblem] = useState('');
  const readLayout = useReadLayout();
  const check = useReviewStatement();
  const save = useImportStatement();

  async function choose() {
    setProblem('');
    let picked;
    try {
      picked = await pickFile();
    } catch {
      setProblem('This file could not be opened. Try another one.');
      return;
    }
    if (picked === null) return;
    if (picked === 'tooBig') {
      setProblem(tooBig);
      return;
    }
    if (picked.base64 === '') {
      setProblem('This file is empty.');
      return;
    }
    setFile(picked);
    setPassword('');
    open(picked, '');
  }

  function open(chosen: PickedFile, secret: string) {
    setProblem('');
    readLayout.mutate(
      { accountId: account.id, file: chosen.base64, ...(secret && { password: secret }) },
      {
        onSuccess: (read) => {
          setLayout(read);
          setForm(startColumns(read, isDebt(account.type)));
          setIncludeMatches(false);
          setStep({ at: 'columns' });
        },
        onError: (error) => {
          const locked = needsPassword(error);
          // The first time, the page itself asks.
          if (!locked || secret) setProblem(importErrorText(error));
          setStep({ at: locked ? 'password' : 'file' });
        },
      },
    );
  }

  function runCheck(columns: StatementColumns, matches: boolean) {
    if (!file) return;
    setProblem('');
    check.mutate(
      {
        accountId: account.id,
        file: file.base64,
        ...(password && { password }),
        columns,
        includeMatches: matches,
      },
      {
        onSuccess: (review) => {
          setIncludeMatches(matches);
          setStep({ at: 'review', columns, review });
        },
        onError: (error) => {
          setProblem(importErrorText(error));
        },
      },
    );
  }

  function add(columns: StatementColumns) {
    if (!file) return;
    setProblem('');
    save.mutate(
      {
        accountId: account.id,
        file: file.base64,
        ...(password && { password }),
        fileName: file.name.slice(0, 500),
        columns,
        includeMatches,
      },
      {
        onSuccess: (added) => {
          setStep({ at: 'done', added });
        },
        onError: (error) => {
          setProblem(importErrorText(error));
        },
      },
    );
  }

  if (step.at === 'done') {
    return (
      <Done
        key="done"
        added={step.added}
        onAnother={() => {
          setStep({ at: 'file' });
        }}
      />
    );
  }
  if (step.at === 'review') {
    return (
      <Page key="review">
        <Review review={step.review} account={account} locale={locale} />
        {step.review.matches > 0 && (
          <Checkbox
            label={`Also import ${transactionCount(step.review.matches)} with the same date and amount as one you added by hand`}
            checked={includeMatches}
            onChange={(matches) => {
              if (!check.isPending) runCheck(step.columns, matches);
            }}
          />
        )}
        <View>
          <Problem text={problem} />
          {step.review.count > 0 && (
            <Button
              label={`Import ${transactionCount(step.review.count)}`}
              busy={save.isPending || check.isPending}
              onPress={() => {
                add(step.columns);
              }}
            />
          )}
          <Button
            quiet
            label="Change the columns"
            disabled={save.isPending}
            onPress={() => {
              setProblem('');
              setStep({ at: 'columns' });
            }}
          />
        </View>
      </Page>
    );
  }
  if (step.at === 'password' && file) {
    const submit = () => {
      if (password === '') setProblem('Enter the password.');
      else open(file, password);
    };
    return (
      <Page key="password">
        <Title text="This PDF has a password" />
        <Body text="Your bank says what it is in the email with the statement or on its website. Fina uses it to read this file and does not keep it." />
        <View>
          <Field
            label={`Password for ${file.name}`}
            value={password}
            secureTextEntry
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            maxLength={200}
            onChangeText={(text) => {
              setProblem('');
              setPassword(text);
            }}
            onSubmitEditing={submit}
          />
        </View>
        <View>
          <Problem text={problem} />
          <Button label="Open the statement" busy={readLayout.isPending} onPress={submit} />
          <Button
            quiet
            label="Choose another file"
            disabled={readLayout.isPending}
            onPress={() => {
              setProblem('');
              setStep({ at: 'file' });
            }}
          />
        </View>
      </Page>
    );
  }
  if (step.at === 'columns' && layout && form) {
    return (
      <Page key="columns">
        <ColumnsStep
          fileName={file?.name ?? ''}
          layout={layout}
          form={form}
          onChange={(next) => {
            setProblem('');
            setForm({ ...form, ...next });
          }}
        />
        <View>
          <Problem text={problem} />
          <Button
            label="Check the transactions"
            busy={check.isPending}
            onPress={() => {
              const read = readColumns(form);
              if ('problem' in read) setProblem(read.problem);
              else runCheck(read.value, false);
            }}
          />
          <Button
            quiet
            label="Choose another file"
            disabled={check.isPending}
            onPress={() => {
              setProblem('');
              setStep({ at: 'file' });
            }}
          />
        </View>
      </Page>
    );
  }
  return (
    <Page key="file">
      <Title text={`Import into ${accountTitle(account)}`} />
      <Body text="Download a statement from your bank as PDF, Excel or CSV, then choose it here. Excel or CSV is more exact if your bank offers it. You can check everything before it is added, and undo it afterwards." />
      <Body text="Fina reads the file and does not keep it. Account, card and payment reference numbers are cut to their last four digits." />
      <View>
        <Problem text={problem} />
        <Button label="Choose a file" busy={readLayout.isPending} onPress={() => void choose()} />
      </View>
    </Page>
  );
}

interface ColumnsStepProps {
  fileName: string;
  layout: StatementLayout;
  form: ColumnsForm;
  onChange: (next: Partial<ColumnsForm>) => void;
}

function ColumnsStep({ fileName, layout, form, onChange }: ColumnsStepProps) {
  const { columns } = layout;
  return (
    <>
      <Title text="Which column is which?" />
      <Body
        text={`From ${fileName}. Fina has filled in what it recognised. Change anything that is wrong.`}
      />
      <ColumnPicker
        label="Date"
        columns={columns}
        value={form.date}
        onChange={(date) => {
          onChange({ date });
        }}
      />
      <Choices
        label="How are dates written?"
        options={[
          { value: 'dayFirst', label: 'Day first', hint: '05/12/2026 is 5 December' },
          { value: 'monthFirst', label: 'Month first', hint: '12/05/2026 is 5 December' },
        ]}
        value={form.dateOrder}
        onChange={(dateOrder) => {
          onChange({ dateOrder });
        }}
      />
      <ColumnPicker
        label="Description"
        columns={columns}
        value={form.description}
        onChange={(description) => {
          onChange({ description });
        }}
      />
      <Choices
        label="How are amounts listed?"
        options={[
          { value: 'two', label: 'Two columns', hint: 'One for money out, one for money in' },
          { value: 'one', label: 'One column', hint: 'With a minus sign, or Dr and Cr' },
        ]}
        value={form.kind}
        onChange={(kind) => {
          onChange({ kind });
        }}
      />
      {form.kind === 'two' && (
        <>
          <ColumnPicker
            label="Money out"
            hint="Often called withdrawal or debit."
            columns={columns}
            value={form.out}
            onChange={(out) => {
              onChange({ out });
            }}
          />
          <ColumnPicker
            label="Money in"
            hint="Often called deposit or credit."
            columns={columns}
            value={form.in}
            onChange={(value) => {
              onChange({ in: value });
            }}
          />
        </>
      )}
      {form.kind === 'one' && (
        <>
          <ColumnPicker
            label="Amount"
            columns={columns}
            value={form.column}
            onChange={(column) => {
              onChange({ column });
            }}
          />
          <ColumnPicker
            label="Dr or Cr"
            none="No such column"
            columns={columns}
            value={form.direction}
            onChange={(direction) => {
              onChange({ direction });
            }}
          />
          <Choices
            label="An amount with no sign, Dr or Cr is"
            options={[
              { value: 'out', label: 'Money out' },
              { value: 'in', label: 'Money in' },
            ]}
            value={form.plain}
            onChange={(plain) => {
              onChange({ plain });
            }}
          />
        </>
      )}
    </>
  );
}

function Review({
  review,
  account,
  locale,
}: {
  review: StatementReview;
  account: Account;
  locale: string;
}) {
  const { colors } = useTheme();
  const { count, sample, unread, unreadCount } = review;
  const muted = { color: colors.textMuted };
  const text = { color: colors.text };
  return (
    <>
      <Title text={count === 0 ? 'Nothing to import' : `${transactionCount(count)} to import`} />
      {count > 0 ? (
        <View>
          <Text style={[styles.body, text]}>{period(review, locale)}</Text>
          <Text style={[styles.body, text]}>Money in: {amountText(review.moneyIn, locale)}</Text>
          <Text style={[styles.body, text]}>Money out: {amountText(review.moneyOut, locale)}</Text>
        </View>
      ) : (
        review.duplicates === 0 &&
        review.matches === 0 && (
          <Body text="No transactions were found with these columns. Check that they are right." />
        )
      )}
      {reviewNotes(review, account.openingDate, locale).map((note) => (
        <Body key={note} text={note} />
      ))}
      {sample.length > 0 && (
        <View>
          <Text role="heading" style={[styles.heading, text]}>
            {sample.length < count ? `The first ${String(sample.length)}` : 'All of them'}
          </Text>
          {sample.map((t, i) => (
            <View key={i} style={[styles.row, { borderColor: colors.border }]}>
              <View style={styles.rowText}>
                <Text style={[styles.body, text]}>{t.description}</Text>
                <Text style={[styles.small, muted]}>{showDay(t.bookedOn, locale)}</Text>
              </View>
              <Text style={[styles.amount, text]}>{amountText(t.amount, locale)}</Text>
            </View>
          ))}
        </View>
      )}
      {unreadCount > 0 && (
        <View>
          <Text role="heading" style={[styles.heading, text]}>
            {unreadCount === 1
              ? '1 line will be left out'
              : `${String(unreadCount)} lines will be left out`}
          </Text>
          <Text style={[styles.small, muted]}>
            Opening balances and totals belong here. If a transaction does, add it by hand.
          </Text>
          {unread.map((u) => (
            <View key={u.line} style={[styles.unread, { borderColor: colors.border }]}>
              <Text style={[styles.small, text]}>{u.text}</Text>
              <Text style={[styles.small, muted]}>
                Line {u.line}. {unreadReason[u.reason]}.
              </Text>
            </View>
          ))}
          {unreadCount > unread.length && (
            <Text style={[styles.small, muted]}>
              And {String(unreadCount - unread.length)} more.
            </Text>
          )}
        </View>
      )}
    </>
  );
}

function Done({ added, onAnother }: { added: Import; onAnother: () => void }) {
  const undo = useUndoImport();
  const unsorted = useUnsorted().data ?? 0;
  return (
    <Page>
      <Title text={`${transactionCount(added.count)} imported`} />
      <Body text="To undo this later, open the account and choose Imported statements." />
      <View>
        <Problem text={undo.error ? importErrorText(undo.error) : ''} />
        <Button
          label="See the account"
          disabled={undo.isPending}
          onPress={() => {
            router.back();
          }}
        />
        {unsorted > 0 && (
          <Button
            quiet
            label={unsortedText(unsorted)}
            disabled={undo.isPending}
            onPress={() => {
              router.push({ pathname: '/transactions', params: { category: 'none' } });
            }}
          />
        )}
        <Button
          quiet
          label="Import another statement"
          disabled={undo.isPending}
          onPress={onAnother}
        />
        <DeleteButton
          label="Undo this import"
          question={`This removes the ${transactionCount(added.count)} it added.`}
          busy={undo.isPending}
          onDelete={() => {
            undo.mutate(added.id, {
              onSuccess: () => {
                router.back();
              },
            });
          }}
        />
      </View>
    </Page>
  );
}

function Title({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text role="heading" style={[styles.title, { color: colors.text }]}>
      {text}
    </Text>
  );
}

function Body({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[styles.body, { color: colors.textMuted }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  title: { fontSize: fontSize.lg, fontWeight: '700' },
  heading: { fontSize: fontSize.md, fontWeight: '600', marginBottom: space.xs },
  body: { fontSize: fontSize.md, lineHeight: 24 },
  small: { fontSize: fontSize.sm, lineHeight: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.sm,
  },
  rowText: { flex: 1 },
  amount: { fontSize: fontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  unread: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
});
