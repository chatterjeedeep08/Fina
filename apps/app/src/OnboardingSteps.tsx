import type { Profile } from '@fina/api-client';
import type { OnboardingStep } from '@fina/contracts';
import { formatMoney, riskAppetite, type RiskAppetite, type RiskQuestion } from '@fina/domain';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AmountField, Button, Choices, Field } from './controls';
import {
  allRiskAnswers,
  cleanRate,
  costsTotal,
  emptyDebt,
  type CostKind,
  type DebtForm,
  type Forms,
} from './onboarding';
import { fontSize, space, useTheme } from './theme';

type Country = Profile['countries'][number];

interface StepProps<F> {
  form: F;
  onChange: (form: F) => void;
  countries: Country[];
  /** The one chosen in the first step. */
  country: Country;
}

interface StepText {
  title: string;
  lead: string;
}

export const stepText: Record<OnboardingStep, StepText> = {
  country: {
    title: 'Where do you live?',
    lead: 'This sets your currency and the tax rules Fina works with.',
  },
  income: {
    title: 'Your income',
    lead: 'Count what reaches your bank account after tax and deductions.',
  },
  household: { title: 'Your household', lead: 'Who your income has to cover.' },
  fixed_costs: {
    title: 'Fixed monthly costs',
    lead: 'What you have to pay every month, whatever happens. A rough figure is fine.',
  },
  debts: { title: 'Your debts', lead: 'Leave a balance or rate empty if you do not know it.' },
  risk: {
    title: 'You and risk',
    lead: 'Five quick questions. There are no right answers.',
  },
  tax: {
    title: 'Your tax regime',
    lead: 'India has two ways to work out income tax. Which one do you use?',
  },
};

const yesNo = [
  { value: true, label: 'Yes' },
  { value: false, label: 'No' },
] as const;

function Muted({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.note, { color: colors.textMuted }]}>{children}</Text>;
}

function CountryStep({ form, onChange, countries }: StepProps<Forms['country']>) {
  return (
    <>
      <Choices
        label="Country"
        options={countries.map((c) => ({
          value: c.code,
          label: c.name,
          hint: `Amounts in ${c.currency}`,
        }))}
        value={form.code}
        onChange={(code) => {
          onChange({ code });
        }}
      />
      {countries.length === 1 && <Muted>Fina works only here for now.</Muted>}
    </>
  );
}

function IncomeStep({ form, onChange, country }: StepProps<Forms['income']>) {
  return (
    <>
      <View>
        <AmountField
          label="Take-home income in a month"
          hint="If it changes, use a typical month."
          value={form.monthly}
          onChange={(monthly) => {
            onChange({ ...form, monthly });
          }}
          currency={country.currency}
          locale={country.locale}
        />
      </View>
      <Choices
        label="How often are you paid?"
        options={[
          { value: 'monthly', label: 'Once a month' },
          { value: 'weekly', label: 'Weekly or more often' },
          { value: 'irregular', label: 'No fixed schedule' },
        ]}
        value={form.frequency}
        onChange={(frequency) => {
          onChange({ ...form, frequency });
        }}
      />
      <Choices
        label="How steady is it?"
        options={[
          { value: 'salaried', label: 'Steady', hint: 'A salary or pension, about the same' },
          { value: 'variable', label: 'It varies', hint: 'Freelance, gig work or commission' },
          { value: 'business', label: 'From my own business' },
        ]}
        value={form.stability}
        onChange={(stability) => {
          onChange({ ...form, stability });
        }}
      />
    </>
  );
}

function HouseholdStep({ form, onChange }: StepProps<Forms['household']>) {
  return (
    <>
      <View>
        <Field
          label="How many people depend on your income?"
          hint="Children, parents or anyone else you support. Do not count yourself."
          inputMode="numeric"
          autoComplete="off"
          value={form.dependants}
          onChangeText={(text) => {
            onChange({ ...form, dependants: text.replace(/\D/g, '').slice(0, 2) });
          }}
        />
      </View>
      <Choices
        label="Does anyone else help pay the household's costs?"
        options={yesNo}
        value={form.sharesCosts}
        onChange={(sharesCosts) => {
          onChange({ ...form, sharesCosts });
        }}
      />
    </>
  );
}

const costLabels: [CostKind, string][] = [
  ['housing', 'Rent or home loan EMI'],
  ['utilities', 'Electricity, water, gas, phone and internet'],
  ['school_fees', 'School fees'],
  ['other', 'Other fixed costs'],
];

function FixedCostsStep({ form, onChange, country }: StepProps<Forms['fixed_costs']>) {
  const { colors } = useTheme();
  const { currency, locale } = country;
  return (
    <>
      <View style={styles.group}>
        {form.itemised ? (
          <>
            {costLabels.map(([kind, label]) => (
              <View key={kind}>
                <AmountField
                  label={label}
                  value={form.parts[kind]}
                  onChange={(amount) => {
                    onChange({ ...form, parts: { ...form.parts, [kind]: amount } });
                  }}
                  currency={currency}
                  locale={locale}
                />
              </View>
            ))}
            <Text style={[styles.total, { color: colors.text }]}>
              Total: {formatMoney(costsTotal(form.parts, currency), locale)}
            </Text>
          </>
        ) : (
          <View>
            <AmountField
              label="Fixed costs in a month"
              hint="Rent or EMIs, utilities, school fees and the like."
              value={form.total}
              onChange={(total) => {
                onChange({ ...form, total });
              }}
              currency={currency}
              locale={locale}
            />
          </View>
        )}
        <Button
          quiet
          label={form.itemised ? 'Enter one total instead' : 'Add it up item by item'}
          onPress={() => {
            onChange({ ...form, itemised: !form.itemised });
          }}
        />
      </View>
      <Choices
        label="Do you have money set aside for emergencies?"
        options={yesNo}
        value={form.hasEmergencyFund}
        onChange={(hasEmergencyFund) => {
          onChange({ ...form, hasEmergencyFund });
        }}
      />
    </>
  );
}

const MAX_DEBTS = 20;

function DebtsStep({ form, onChange, country }: StepProps<Forms['debts']>) {
  const { colors } = useTheme();
  const nextKey = Math.max(-1, ...form.items.map((d) => d.key)) + 1;
  const change = (key: number, patch: Partial<DebtForm>) => {
    onChange({
      ...form,
      items: form.items.map((d) => (d.key === key ? { ...d, ...patch } : d)),
    });
  };
  return (
    <>
      <Choices
        label="Do you owe money on a card or a loan?"
        options={yesNo}
        value={form.any}
        onChange={(any) => {
          onChange({ any, items: any && form.items.length === 0 ? [emptyDebt(0)] : form.items });
        }}
      />
      {form.any === true &&
        form.items.map((debt, i) => (
          <View
            key={debt.key}
            role="group"
            aria-label={`Debt ${String(i + 1)}`}
            style={[styles.card, { borderColor: colors.border }]}
          >
            <Choices
              label={`Debt ${String(i + 1)}`}
              options={[
                { value: 'credit_card', label: 'Credit card' },
                { value: 'personal_loan', label: 'Personal loan' },
                { value: 'home_loan', label: 'Home loan' },
                { value: 'vehicle_loan', label: 'Vehicle loan' },
                { value: 'other', label: 'Something else' },
              ]}
              value={debt.type}
              onChange={(type) => {
                change(debt.key, { type });
              }}
            />
            <View>
              <AmountField
                label="Still owed"
                value={debt.outstanding}
                onChange={(outstanding) => {
                  change(debt.key, { outstanding });
                }}
                currency={country.currency}
                locale={country.locale}
              />
            </View>
            <View>
              <Field
                label="Interest rate, % a year"
                {...(debt.type === 'credit_card' && {
                  hint: 'Cards often quote a monthly rate. Multiply it by 12.',
                })}
                inputMode="decimal"
                autoComplete="off"
                value={debt.annualRate}
                onChangeText={(text) => {
                  change(debt.key, { annualRate: cleanRate(text) });
                }}
              />
            </View>
            <Button
              quiet
              label={`Remove debt ${String(i + 1)}`}
              onPress={() => {
                const items = form.items.filter((d) => d.key !== debt.key);
                onChange({ any: items.length > 0 ? true : null, items });
              }}
            />
          </View>
        ))}
      {form.any === true && form.items.length < MAX_DEBTS && (
        <Button
          quiet
          label="Add another debt"
          onPress={() => {
            onChange({ ...form, items: [...form.items, emptyDebt(nextKey)] });
          }}
        />
      )}
    </>
  );
}

/** Options run from most cautious to most comfortable with risk, as riskAppetite() expects. */
const riskQuestions: {
  id: RiskQuestion;
  label: string;
  options: [string, string, string, string];
}[] = [
  {
    id: 'horizon',
    label: 'When will you need most of the money you are saving?',
    options: ['Within a year', 'In 1 to 3 years', 'In 3 to 7 years', 'In more than 7 years'],
  },
  {
    id: 'loss',
    label: 'Your savings lose a fifth of their value in a few months. What do you do?',
    options: [
      'Move everything somewhere safe',
      'Move some of it',
      'Wait for it to recover',
      'Put in more while it is low',
    ],
  },
  {
    id: 'range',
    label: 'Which would you pick for money you leave alone for five years?',
    options: [
      'Small growth, almost no chance of loss',
      'Some growth, small ups and downs',
      'More growth, with some bad years',
      'The most growth, with large swings',
    ],
  },
  {
    id: 'experience',
    label: 'Have you held things that go up and down in value, like shares or mutual funds?',
    options: ['Never', 'A little, or long ago', 'Yes, for a year or more', 'Yes, for many years'],
  },
  {
    id: 'cushion',
    label: 'If your income stopped today, how long could you live on your savings?',
    options: ['Less than a month', '1 to 3 months', '3 to 6 months', 'More than 6 months'],
  },
];

const appetiteText: Record<RiskAppetite, StepText> = {
  cautious: {
    title: 'Cautious',
    lead: 'Keeping your money safe matters more to you right now than growing it fast.',
  },
  balanced: {
    title: 'Balanced',
    lead: 'You can accept some ups and downs for better growth, with a safe base underneath.',
  },
  adventurous: {
    title: 'Comfortable with risk',
    lead: 'You have the time and the savings to sit through large swings for more growth.',
  },
};

function RiskStep({ form, onChange }: StepProps<Forms['risk']>) {
  const { colors } = useTheme();
  const answers = allRiskAnswers(form);
  const result = answers && appetiteText[riskAppetite(answers)];
  return (
    <>
      {riskQuestions.map(({ id, label, options }) => (
        <Choices
          key={id}
          label={label}
          options={options.map((option, value) => ({ value, label: option }))}
          value={form[id] ?? null}
          onChange={(value) => {
            onChange({ ...form, [id]: value });
          }}
        />
      ))}
      <View accessibilityLiveRegion="polite">
        {result && (
          <View style={[styles.result, { backgroundColor: colors.surface }]}>
            <Text style={[styles.note, { color: colors.textMuted }]}>Your answers suggest</Text>
            <Text style={[styles.resultTitle, { color: colors.text }]}>{result.title}</Text>
            <Text style={[styles.resultText, { color: colors.text }]}>{result.lead}</Text>
          </View>
        )}
      </View>
    </>
  );
}

function TaxStep({ form, onChange }: StepProps<Forms['tax']>) {
  return (
    <Choices
      label="Tax regime"
      options={[
        {
          value: 'new',
          label: 'New regime',
          hint: 'Lower rates, few deductions. Applies unless you choose the old one.',
        },
        {
          value: 'old',
          label: 'Old regime',
          hint: 'Higher rates, with deductions such as 80C, 80D and HRA.',
        },
        { value: 'unsure', label: 'Not sure', hint: 'You can still finish.' },
      ]}
      value={form.regime}
      onChange={(regime) => {
        onChange({ regime });
      }}
    />
  );
}

export type StepBody<S extends OnboardingStep> = (props: StepProps<Forms[S]>) => ReactNode;

export const stepBody: { [S in OnboardingStep]: StepBody<S> } = {
  country: CountryStep,
  income: IncomeStep,
  household: HouseholdStep,
  fixed_costs: FixedCostsStep,
  debts: DebtsStep,
  risk: RiskStep,
  tax: TaxStep,
};

const styles = StyleSheet.create({
  note: { fontSize: fontSize.sm, lineHeight: 18 },
  group: { gap: space.md },
  total: { fontSize: fontSize.md, fontWeight: '700' },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: space.md,
    gap: space.md,
  },
  result: { borderRadius: 10, padding: space.md, gap: space.xs },
  resultTitle: { fontSize: fontSize.lg, fontWeight: '700' },
  resultText: { fontSize: fontSize.md, lineHeight: 22 },
});
