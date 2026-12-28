import type { TaxSlab } from '@fina/domain';
import { describe, expect, test } from 'vitest';
import { jurisdictions } from './index';
import { india } from './in';
import { rulesOn, type RuleParam } from './rules';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const ppf = (value: string, validFrom: string, validTo: string | null): RuleParam => ({
  key: 'ppf.interest_rate',
  value,
  validFrom,
  validTo,
  sourceUrl: 'https://example.test',
  sourceTitle: 'T',
});

function problems(params: readonly RuleParam[]): string[] {
  const found: string[] = [];
  for (const p of params) {
    if (!URL.canParse(p.sourceUrl) || new URL(p.sourceUrl).protocol !== 'https:') {
      found.push(`${p.key}: no source URL`);
    }
    if (!DATE.test(p.validFrom) || (p.validTo !== null && !DATE.test(p.validTo))) {
      found.push(`${p.key}: bad date`);
    }
    if (p.validTo !== null && p.validTo < p.validFrom)
      found.push(`${p.key}: ends before it starts`);
  }
  const ordered = [...params].sort((a, b) => (a.validFrom < b.validFrom ? -1 : 1));
  for (const [i, a] of ordered.entries()) {
    const next = ordered.slice(i + 1).find((b) => b.key === a.key);
    if (next && (a.validTo === null || a.validTo >= next.validFrom))
      found.push(`${a.key}: overlap`);
  }
  return found;
}

describe.each(jurisdictions.map((j) => [j.name, j] as const))('%s', (_name, { rules }) => {
  test('every rule has a source and dates, and none overlap', () => {
    expect(problems(rules)).toEqual([]);
  });
});

test('the check above notices a missing source and an overlap', () => {
  expect(problems([{ ...ppf('7', '2026-01-01', null), sourceUrl: '' }])).toHaveLength(1);
  expect(problems([ppf('8', '2026-03-31', null), ppf('7', '2026-01-01', '2026-03-31')])).toEqual([
    'ppf.interest_rate: overlap',
  ]);
  expect(problems([ppf('7', '2026-01-01', '2026-03-31'), ppf('8', '2026-04-01', null)])).toEqual(
    [],
  );
});

describe('rulesOn', () => {
  const params = [ppf('8', '2026-04-01', '2026-06-30'), ppf('7', '2026-01-01', '2026-03-31')];
  const on = (date: string) => rulesOn(params, date)['ppf.interest_rate'];

  test('picks the rule in force, on its first and last day too', () => {
    expect(on('2026-03-31')).toMatchObject({ value: '7', outdated: false });
    expect(on('2026-04-01')).toMatchObject({ value: '8', outdated: false });
    expect(on('2026-06-30')).toMatchObject({ value: '8', outdated: false });
  });

  test('says so when the newest known rule has ended', () => {
    expect(on('2026-07-01')).toMatchObject({ value: '8', outdated: true });
  });

  test('has nothing before the first rule starts', () => {
    expect(on('2025-12-31')).toBeUndefined();
  });
});

describe('India, tax year 2026-27', () => {
  const rules = rulesOn(india.rules, '2026-12-28');

  /** Tax in paise, before rebate, surcharge and cess. */
  function taxOn(income: bigint, slabs: readonly TaxSlab[] = []): bigint {
    let from = 0n;
    let tax = 0n;
    for (const { upTo, rate } of slabs) {
      const to = upTo === null || BigInt(upTo) > income ? income : BigInt(upTo);
      if (to > from) tax += ((to - from) * BigInt(rate)) / 100n;
      from = to;
    }
    return tax;
  }

  // The law sets each rebate to exactly cancel the tax at its income limit, so
  // a slip in the slabs, the limit or the rebate breaks this.
  test.each([
    ['new', rules['tax.new.slabs']?.value, rules['tax.new.rebate']?.value],
    ['old', rules['tax.old.slabs']?.value.under60, rules['tax.old.rebate']?.value],
  ])('%s regime: the largest rebate is the tax at the income limit', (_regime, slabs, rebate) => {
    expect(rebate).toBeDefined();
    expect(taxOn(BigInt(rebate?.incomeLimit ?? 0), slabs).toString()).toBe(rebate?.maxRebate);
  });

  test('every rule is known today', () => {
    const keys = new Set(india.rules.map((r) => r.key));
    expect(Object.keys(rules).sort()).toEqual([...keys].sort());
    expect(Object.values(rules).filter((r) => r.outdated)).toEqual([]);
  });
});
