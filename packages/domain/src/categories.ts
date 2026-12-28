/**
 * What a transaction can be for, in two levels. The ids are stored with
 * transactions, so never rename or reuse one. Labels can change freely.
 */
export const categoryGroups = [
  {
    label: 'Income',
    categories: [
      { id: 'salary', label: 'Salary' },
      { id: 'business_income', label: 'Business income' },
      { id: 'interest', label: 'Interest and dividends' },
      { id: 'refund', label: 'Refunds and cashback' },
      { id: 'other_income', label: 'Other income' },
    ],
  },
  {
    label: 'Home',
    categories: [
      { id: 'rent', label: 'Rent' },
      { id: 'home_upkeep', label: 'Maintenance and repairs' },
      { id: 'home_loan', label: 'Home loan EMI' },
    ],
  },
  {
    label: 'Food',
    categories: [
      { id: 'groceries', label: 'Groceries' },
      { id: 'dining', label: 'Eating out' },
      { id: 'food_delivery', label: 'Food delivery' },
    ],
  },
  {
    label: 'Transport',
    categories: [
      { id: 'fuel', label: 'Fuel' },
      { id: 'cab', label: 'Cabs and autos' },
      { id: 'public_transport', label: 'Metro and local bus' },
      { id: 'vehicle_upkeep', label: 'Parking, tolls and servicing' },
      { id: 'vehicle_loan', label: 'Vehicle loan EMI' },
    ],
  },
  { label: 'Travel', categories: [{ id: 'travel', label: 'Trips, tickets and hotels' }] },
  {
    label: 'Bills',
    categories: [
      { id: 'electricity', label: 'Electricity' },
      { id: 'water', label: 'Water' },
      { id: 'gas', label: 'Cooking gas' },
      { id: 'mobile', label: 'Mobile' },
      { id: 'broadband', label: 'Broadband' },
      { id: 'dth', label: 'DTH and cable TV' },
    ],
  },
  { label: 'Shopping', categories: [{ id: 'shopping', label: 'Shopping' }] },
  {
    label: 'Entertainment',
    categories: [
      { id: 'subscriptions', label: 'Subscriptions and apps' },
      { id: 'outings', label: 'Movies, events and games' },
    ],
  },
  {
    label: 'Health and care',
    categories: [
      { id: 'medical', label: 'Doctors and medicines' },
      { id: 'fitness', label: 'Fitness' },
      { id: 'personal_care', label: 'Salon and personal care' },
    ],
  },
  { label: 'Education', categories: [{ id: 'education', label: 'Education' }] },
  {
    label: 'Family and giving',
    categories: [
      { id: 'family_support', label: 'Family support' },
      { id: 'giving', label: 'Gifts and donations' },
    ],
  },
  { label: 'Insurance', categories: [{ id: 'insurance', label: 'Insurance' }] },
  {
    label: 'Savings and investments',
    categories: [
      { id: 'mutual_funds', label: 'Mutual funds and SIPs' },
      { id: 'stocks', label: 'Shares and brokers' },
      { id: 'ppf', label: 'PPF' },
      { id: 'nps', label: 'NPS' },
      { id: 'deposits', label: 'Fixed and recurring deposits' },
      { id: 'gold', label: 'Gold' },
      { id: 'investment_payout', label: 'Money back from investments' },
    ],
  },
  {
    label: 'Loans and cards',
    categories: [
      { id: 'loan_repayment', label: 'Loan repayment' },
      { id: 'card_payment', label: 'Credit card bill' },
    ],
  },
  {
    label: 'Transfers',
    categories: [
      { id: 'own_transfer', label: 'Between my own accounts' },
      { id: 'person_transfer', label: 'To or from people I know' },
    ],
  },
  { label: 'Cash', categories: [{ id: 'cash', label: 'Cash withdrawal' }] },
  {
    label: 'Charges and tax',
    categories: [
      { id: 'bank_fees', label: 'Bank fees and charges' },
      { id: 'tax', label: 'Tax' },
    ],
  },
  { label: 'Other', categories: [{ id: 'other', label: 'Other' }] },
] as const satisfies readonly {
  label: string;
  categories: readonly { id: string; label: string }[];
}[];

export type CategoryId = (typeof categoryGroups)[number]['categories'][number]['id'];

const labels = new Map<string, string>(
  categoryGroups.flatMap((g) => g.categories.map((c) => [c.id, c.label] as const)),
);

export const categoryIds = [...labels.keys()] as [CategoryId, ...CategoryId[]];
export const isCategory = (id: string | null): id is CategoryId => id !== null && labels.has(id);
export const categoryLabel = (id: CategoryId): string => labels.get(id) as string;
