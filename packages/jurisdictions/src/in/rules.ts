import type { MinorAmount, SurchargeBand } from '@fina/domain';
import type { RuleParam } from '../rules';

const rupees = (amount: number): MinorAmount => String(BigInt(amount) * 100n);
const LAKH = 100_000;
const CRORE = 100 * LAKH;

/**
 * Financial year 2026-27, which the Income-tax Act, 2025 calls tax year
 * 2026-27. That Act replaced the 1961 one on 1 April 2026 and renumbered it:
 * 80C is now section 123, 80D is 126, 87A is 156 and 115BAC is 202.
 */
const taxYear = { validFrom: '2026-04-01', validTo: '2027-03-31' };

const financeAct = {
  sourceUrl: 'https://egazette.gov.in/WriteReadData/2026/271439.pdf',
  sourceTitle: 'Finance Act, 2026',
};
const section = (number: number, page: string) => ({
  sourceUrl: `https://www.incometaxindia.gov.in/w/${page}`,
  sourceTitle: `Income-tax Act, 2025, section ${String(number)}`,
});

const surchargeTo2Crore: SurchargeBand[] = [
  { above: rupees(50 * LAKH), rate: '10' },
  { above: rupees(CRORE), rate: '15' },
  { above: rupees(2 * CRORE), rate: '25' },
];

/**
 * To change a rule, end the old row with validTo and add a new one. Rows are
 * copied into the rule_params table by the API's migrate script.
 */
export const rules: readonly RuleParam[] = [
  {
    key: 'tax.new.slabs',
    value: [
      { upTo: rupees(4 * LAKH), rate: '0' },
      { upTo: rupees(8 * LAKH), rate: '5' },
      { upTo: rupees(12 * LAKH), rate: '10' },
      { upTo: rupees(16 * LAKH), rate: '15' },
      { upTo: rupees(20 * LAKH), rate: '20' },
      { upTo: rupees(24 * LAKH), rate: '25' },
      { upTo: null, rate: '30' },
    ],
    ...taxYear,
    ...section(202, 'section-202-76'),
  },
  {
    key: 'tax.new.standard_deduction',
    value: rupees(75_000),
    ...taxYear,
    ...section(19, 'section-19-206'),
  },
  {
    key: 'tax.new.rebate',
    value: { incomeLimit: rupees(12 * LAKH), maxRebate: rupees(60_000), marginalRelief: true },
    ...taxYear,
    ...section(156, 'section-156-88'),
  },
  {
    // At most 15% on tax on dividends and on some capital gains, in both regimes.
    key: 'tax.new.surcharge',
    value: surchargeTo2Crore,
    ...taxYear,
    ...financeAct,
  },
  {
    // Ages are for residents. Everyone else uses under60.
    key: 'tax.old.slabs',
    value: {
      under60: [
        { upTo: rupees(2.5 * LAKH), rate: '0' },
        { upTo: rupees(5 * LAKH), rate: '5' },
        { upTo: rupees(10 * LAKH), rate: '20' },
        { upTo: null, rate: '30' },
      ],
      from60to79: [
        { upTo: rupees(3 * LAKH), rate: '0' },
        { upTo: rupees(5 * LAKH), rate: '5' },
        { upTo: rupees(10 * LAKH), rate: '20' },
        { upTo: null, rate: '30' },
      ],
      from80: [
        { upTo: rupees(5 * LAKH), rate: '0' },
        { upTo: rupees(10 * LAKH), rate: '20' },
        { upTo: null, rate: '30' },
      ],
    },
    ...taxYear,
    ...financeAct,
  },
  {
    key: 'tax.old.standard_deduction',
    value: rupees(50_000),
    ...taxYear,
    ...section(19, 'section-19-206'),
  },
  {
    key: 'tax.old.rebate',
    value: { incomeLimit: rupees(5 * LAKH), maxRebate: rupees(12_500), marginalRelief: false },
    ...taxYear,
    ...section(156, 'section-156-88'),
  },
  {
    key: 'tax.old.surcharge',
    value: [...surchargeTo2Crore, { above: rupees(5 * CRORE), rate: '37' }],
    ...taxYear,
    ...financeAct,
  },
  { key: 'tax.cess', value: '4', ...taxYear, ...financeAct },
  {
    key: 'deduction.savings_limit',
    value: rupees(1.5 * LAKH),
    ...taxYear,
    ...section(123, 'section-123-96'),
  },
  {
    key: 'deduction.health_insurance',
    value: {
      family: rupees(25_000),
      familySenior: rupees(50_000),
      parents: rupees(25_000),
      parentsSenior: rupees(50_000),
      preventiveCheckup: rupees(5_000),
    },
    ...taxYear,
    ...section(126, 'section-126-96'),
  },
  {
    // Set every quarter, announced in its last days for the next one.
    key: 'ppf.interest_rate',
    value: '7.1',
    validFrom: '2026-10-01',
    validTo: '2026-12-31',
    sourceUrl: 'https://dea.gov.in/files/budget_division_documents/R.pdf',
    sourceTitle: 'Ministry of Finance, small savings rates for October to December 2026',
  },
  {
    key: 'epf.contribution',
    value: { employee: '12', employer: '12', reduced: '10' },
    validFrom: '2026-06-29',
    validTo: null,
    sourceUrl: 'https://egazette.gov.in/WriteReadData/2026/273957.pdf',
    sourceTitle: "Employees' Provident Fund Scheme, 2026, paragraph 18",
  },
  {
    key: 'epf.pension_share',
    value: '8.33',
    validFrom: '2026-09-17',
    validTo: null,
    sourceUrl: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314111&reg=48&lang=2',
    sourceTitle: 'EPFO press release on the ₹25,000 wage ceiling',
  },
  {
    // Rs 15,000 until 16 September 2026.
    key: 'epf.wage_ceiling',
    value: rupees(25_000),
    validFrom: '2026-09-17',
    validTo: null,
    sourceUrl: 'https://egazette.gov.in/WriteReadData/2026/276299.pdf',
    sourceTitle: 'Ministry of Labour notification S.O. 5109(E), 17 September 2026',
  },
  {
    key: 'epf.last_declared_interest_rate',
    value: { rate: '8.25', financialYear: '2025-26' },
    validFrom: '2026-07-01',
    validTo: null,
    sourceUrl:
      'https://newsonair.gov.in/epfo-notifies-8-25-interest-rate-on-epf-deposits-for-fy-2025-26/',
    sourceTitle: 'All India Radio News, 1 July 2026',
  },
  {
    // The Reserve Bank's target for consumer prices, set for five years.
    key: 'projection.inflation',
    value: '4',
    validFrom: '2026-04-01',
    validTo: '2031-03-31',
    sourceUrl: 'https://egazette.gov.in/WriteReadData/2026/271285.pdf',
    sourceTitle: 'Ministry of Finance notification S.O. 1580(E), 25 March 2026',
  },
];
