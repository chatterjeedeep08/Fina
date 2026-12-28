import type {
  Account,
  AlikeTransactions,
  NewAccount,
  NewTransaction,
  Transaction,
} from '@fina/api-client';
import type { AccountType } from '@fina/contracts';
import {
  categoryLabel,
  formatMoney,
  isZero,
  moneyToPlain,
  negate,
  plainToMoney,
  sum,
  type CategoryId,
  type CurrencyCode,
  type Money,
} from '@fina/domain';
import { dayToText, parseDay, showDay, today } from './day';
import { fromWire, toWire } from './onboarding';

// What the account and transaction forms hold while being filled in, how that
// turns into requests, and how balances read. Amounts are plain decimal
// strings and days are as typed.

/** Accounts where owing money is the usual state. */
export const isDebt = (type: AccountType): boolean => type === 'card' || type === 'loan';

export const typeLabel: Record<AccountType, string> = {
  bank: 'Bank account',
  card: 'Credit card',
  cash: 'Cash',
  wallet: 'Wallet',
  loan: 'Loan',
};

export const balanceLabel: Record<AccountType, string> = {
  bank: 'Balance',
  card: 'Amount you owe',
  cash: 'Cash you have',
  wallet: 'Balance',
  loan: 'Amount you owe',
};

/** The tick box for a balance the other way round from usual, where that happens. */
export const oppositeLabel: Partial<Record<AccountType, string>> = {
  bank: 'This account is overdrawn',
  card: 'The card is in credit: the bank owes me this',
};

export const hasNumber = (type: AccountType): boolean => type !== 'cash';

export const directionHint: Record<AccountType, { out: string; in: string }> = {
  bank: { out: 'Spending, bills, transfers out', in: 'Salary, refunds, transfers in' },
  card: { out: 'A purchase or a fee', in: 'A payment to the card, or a refund' },
  cash: { out: 'Something you paid for', in: 'Cash you received or withdrew' },
  wallet: { out: 'Something you paid for', in: 'A top-up or refund' },
  loan: { out: 'Interest or a fee added', in: 'A repayment' },
};

export interface AccountForm {
  type: AccountType | null;
  name: string;
  last4: string;
  amount: string;
  /** Overdrawn, or for a card in credit. */
  opposite: boolean;
  openingDay: string;
}

const absolute = (m: Money): Money => (m.amountMinor < 0n ? negate(m) : m);

export function startAccount(account?: Account): AccountForm {
  if (!account) {
    return {
      type: null,
      name: '',
      last4: '',
      amount: '',
      opposite: false,
      openingDay: dayToText(today()),
    };
  }
  const opening = fromWire(account.openingBalance);
  return {
    type: account.type,
    name: account.name,
    last4: account.last4 ?? '',
    amount: moneyToPlain(absolute(opening)),
    opposite: !isZero(opening) && opening.amountMinor < 0n !== isDebt(account.type),
    openingDay: dayToText(account.openingDate),
  };
}

type Read<T> = { value: T } | { problem: string };

const badDay = 'Enter the date as day, month and year, like 05/12/2026.';

export function readAccount(form: AccountForm, currency: CurrencyCode): Read<NewAccount> {
  const { type, last4, amount, opposite, openingDay } = form;
  if (!type) return { problem: 'Choose what kind of account it is.' };
  const name = form.name.trim();
  if (name === '') return { problem: 'Give the account a name.' };
  if (hasNumber(type) && last4 !== '' && last4.length !== 4) {
    return { problem: 'Enter all four last digits, or leave them out.' };
  }
  const entered = plainToMoney(amount, currency);
  if (!entered) return { problem: 'Enter the amount. Put 0 if there is none.' };
  const openingDate = parseDay(openingDay);
  if (!openingDate) return { problem: badDay };
  if (openingDate > today()) return { problem: 'The start date cannot be in the future.' };
  const negative = isDebt(type) !== (opposite && oppositeLabel[type] !== undefined);
  return {
    value: {
      type,
      name,
      last4: hasNumber(type) && last4 !== '' ? last4 : null,
      openingBalance: toWire(negative ? negate(entered) : entered),
      openingDate,
    },
  };
}

export interface TransactionForm {
  accountId: string | null;
  direction: 'out' | 'in';
  amount: string;
  description: string;
  day: string;
  notes: string;
}

/** A new transaction, in the account it was opened from or the only one there is. */
export function newTransaction(accounts: Account[], accountId?: string): TransactionForm {
  const account =
    accounts.find((a) => a.id === accountId) ?? (accounts.length === 1 ? accounts[0] : undefined);
  return {
    accountId: account?.id ?? null,
    direction: 'out',
    amount: '',
    description: '',
    day: dayToText(today()),
    notes: '',
  };
}

export function startTransaction(t: Transaction): TransactionForm {
  const amount = fromWire(t.amount);
  return {
    accountId: t.accountId,
    direction: amount.amountMinor < 0n ? 'out' : 'in',
    amount: moneyToPlain(absolute(amount)),
    description: t.description,
    day: dayToText(t.bookedOn),
    notes: t.notes ?? '',
  };
}

export function readTransaction(
  form: TransactionForm,
  accounts: Account[],
  locale: string,
  /** The transaction being changed. */
  before?: Transaction,
): Read<NewTransaction> {
  const account = accounts.find((a) => a.id === form.accountId);
  if (!account) return { problem: 'Choose an account.' };
  const amount = plainToMoney(form.amount, account.balance.currency);
  if (!amount || isZero(amount)) return { problem: 'Enter an amount above zero.' };
  const description = form.description.trim();
  if (description === '') return { problem: 'Say what it was for.' };
  const bookedOn = parseDay(form.day);
  if (!bookedOn) return { problem: badDay };
  if (bookedOn > today()) return { problem: 'The date cannot be in the future.' };
  // Imported ones may be from before the account's start. They can stay there.
  if (bookedOn < account.openingDate && bookedOn !== before?.bookedOn) {
    return {
      problem: `${account.name} starts on ${showDay(account.openingDate, locale)}. Choose a date from then on, or edit the account to start earlier.`,
    };
  }
  return {
    value: {
      accountId: account.id,
      bookedOn,
      amount: toWire(form.direction === 'out' ? negate(amount) : amount),
      description,
      notes: form.notes.trim() || null,
    },
  };
}

/** A category, or "none" for transactions without one. */
export type CategoryFilter = CategoryId | 'none';

export interface FilterForm {
  accountId: string | null;
  category: CategoryFilter | null;
  from: string;
  to: string;
  min: string;
  max: string;
}
export const noFilters: FilterForm = {
  accountId: null,
  category: null,
  from: '',
  to: '',
  min: '',
  max: '',
};

export interface Filters {
  accountId?: string;
  category?: CategoryFilter;
  from?: string;
  to?: string;
  minAmount?: string;
  maxAmount?: string;
}

export function readFilters(form: FilterForm, currency: CurrencyCode): Read<Filters> {
  const from = parseDay(form.from);
  const to = parseDay(form.to);
  if ((form.from.trim() !== '' && !from) || (form.to.trim() !== '' && !to)) {
    return { problem: badDay };
  }
  if (from && to && from > to) return { problem: 'The first date is after the last one.' };
  const min = plainToMoney(form.min, currency);
  const max = plainToMoney(form.max, currency);
  if (min && max && min.amountMinor > max.amountMinor) {
    return { problem: 'The lowest amount is above the highest one.' };
  }
  return {
    value: {
      ...(form.accountId !== null && { accountId: form.accountId }),
      ...(form.category !== null && { category: form.category }),
      ...(from && { from }),
      ...(to && { to }),
      ...(min && { minAmount: min.amountMinor.toString() }),
      ...(max && { maxAmount: max.amountMinor.toString() }),
    },
  };
}

/** A balance in words: money owed on a card or loan is not shown as a negative number. */
export function balanceText({ type, balance }: Account, locale: string): string {
  const money = fromWire(balance);
  const shown = formatMoney(isDebt(type) ? absolute(money) : money, locale);
  if (!isDebt(type) || isZero(money)) return shown;
  return money.amountMinor < 0n ? `${shown} owed` : `${shown} in credit`;
}

/** Everything the person has, less everything they owe. */
export const totalOf = (accounts: Account[], currency: CurrencyCode): Money =>
  sum(
    accounts.map((a) => fromWire(a.balance)),
    currency,
  );

export function amountText(amount: Transaction['amount'], locale: string): string {
  const money = fromWire(amount);
  return (money.amountMinor > 0n ? '+' : '') + formatMoney(money, locale);
}

export const accountTitle = ({ name, last4 }: Account): string =>
  last4 === null ? name : `${name} ··${last4}`;

export const categoryText = (category: Transaction['category']): string =>
  category === null ? 'No category' : categoryLabel(category);

/** What ticking "remember" would do. Null when there is nothing to remember it by. */
export function alikeText({ payee, count }: AlikeTransactions): string | null {
  if (payee === null) return null;
  const others =
    count === 0
      ? ''
      : count === 1
        ? ' and 1 other already here'
        : ` and ${String(count)} others already here`;
  return `Use it for new transactions with “${payee}”${others}`;
}

export const unsortedText = (count: number): string =>
  count === 1 ? '1 transaction needs a category' : `${String(count)} transactions need a category`;

export interface DaySection {
  day: string;
  data: Transaction[];
}

/** Splits a list that is already in date order into days. */
export function byDay(transactions: Transaction[]): DaySection[] {
  const sections: DaySection[] = [];
  for (const t of transactions) {
    const last = sections.at(-1);
    if (last?.day === t.bookedOn) last.data.push(t);
    else sections.push({ day: t.bookedOn, data: [t] });
  }
  return sections;
}

export function ledgerErrorText(error: Error): string {
  const { code } = (error.cause ?? {}) as { code?: string };
  switch (code) {
    case 'ACCOUNT_NOT_FOUND':
      return 'This account has been deleted.';
    case 'TRANSACTION_NOT_FOUND':
      return 'This transaction has been deleted.';
    default:
      return 'That did not work. Check your connection and try again.';
  }
}
