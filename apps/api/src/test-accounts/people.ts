import type { NewAccount, StepAnswer } from '@fina/contracts';
import type { CategoryId } from '@fina/domain';
import type { ConsentPurpose } from '@fina/jurisdictions';
import type { z } from 'zod';

/**
 * Five invented people, each in a different situation. No name, number or
 * payment here comes from a real statement; keep it that way.
 */

export interface TestAccount {
  type: z.input<typeof NewAccount>['type'];
  name: string;
  last4: string | null;
  /** Rupees at the start of the account's start date. Negative when money is owed. */
  opening: string;
  /** The start date, as the first of one of MONTHS months. Lines before it are history. */
  startsInMonth?: number;
  /** Brought in as a statement, so the account has an import to look at and undo. See readLines(). */
  statement?: string;
  /** Added one at a time, as a person would. */
  byHand?: string;
}

export interface TestPerson {
  /** What comes before the @ in the email address. */
  name: string;
  situation: string;
  /** Null stops at the consent screen. Otherwise the optional items agreed to. */
  agreesTo: ConsentPurpose[] | null;
  /** Onboarding answers in order. Fewer than seven stops partway. */
  answers: z.input<typeof StepAnswer>[];
  accounts: TestAccount[];
  /** Categories the person picked for every payment to someone. `search` finds one of them. */
  corrections?: [search: string, category: CategoryId][];
}

/** How many calendar months the lines cover. The last is the current one. */
export const MONTHS = 4;

export const inr = (rupees: string) => ({
  amountMinor: rupeesToMinor(rupees).toString(),
  currency: 'INR' as const,
});

export function rupeesToMinor(text: string): bigint {
  const match = /^([+-]?)(\d+)(?:\.(\d\d))?$/.exec(text);
  if (!match) throw new Error(`not an amount: ${text}`);
  const [, sign, rupees = '', paise = '00'] = match;
  const minor = BigInt(rupees + paise);
  return sign === '-' ? -minor : minor;
}

const india = { step: 'country', answer: { countryCode: 'IN' } } as const;

export const people: TestPerson[] = [
  {
    name: 'new',
    situation: 'Signed up a moment ago. Opens on the consent screen.',
    agreesTo: null,
    answers: [],
    accounts: [],
  },
  {
    name: 'halfway',
    situation: 'Left onboarding after three steps. Opens on fixed costs, with no accounts yet.',
    agreesTo: [],
    answers: [
      india,
      {
        step: 'income',
        answer: { monthly: inr('62000'), frequency: 'monthly', stability: 'salaried' },
      },
      { step: 'household', answer: { dependants: 1, sharesCosts: true } },
    ],
    accounts: [],
  },
  {
    name: 'salaried',
    situation: 'Steady salary, saves every month. Bank, credit card and cash accounts.',
    agreesTo: ['analytics', 'marketing'],
    answers: [
      india,
      {
        step: 'income',
        answer: { monthly: inr('95000'), frequency: 'monthly', stability: 'salaried' },
      },
      { step: 'household', answer: { dependants: 0, sharesCosts: false } },
      {
        step: 'fixed_costs',
        answer: {
          monthly: inr('29500'),
          breakdown: {
            housing: inr('24000'),
            utilities: inr('3500'),
            school_fees: inr('0'),
            other: inr('2000'),
          },
          hasEmergencyFund: true,
        },
      },
      { step: 'debts', answer: { items: [] } },
      {
        step: 'risk',
        answer: { answers: { horizon: 3, loss: 2, range: 2, experience: 2, cushion: 3 } },
      },
      { step: 'tax', answer: { regime: 'new' } },
    ],
    accounts: [
      {
        type: 'bank',
        name: 'HDFC salary account',
        last4: '4821',
        opening: '182450.75',
        statement: `
          1  | +95000                    | NEFT CR-CITI0000001-NIMBUS SOFTWARE PVT LTD-TEST PERSON-SALARY-{ref}
          2  | -10000                    | ACH D- INDIAN CLEARING CORP-{ref}
          3  | -24000                    | UPI-GOPAL RAO-GOPALRAO55@OKICICI-ICIC0001234-{ref}-HOUSE RENT
          4  | -1840 -2110 -1655 -1920   | UPI-BLINKIT-BLINKIT.PAYU@HDFCBANK-HDFC0MERUPI-{ref}-UPIINTENT
          5  | -8000 -7412 -9860 -8204   | UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000114-{ref}-PAYMENT ON CRED
          6  | -5000                     | TO TRANSFER-INB PPF DEPOSIT
          8  | -1315 -1180 -960 -905     | UPI-BESCOM-BESCOM.PAYU@HDFCBANK-HDFC0MERUPI-{ref}-BILL
          9  | -943                      | UPI-ACT FIBERNET-ACTFIBERNET@YBL-YESB0YBLUPI-{ref}-BROADBAND
          11 | -3000                     | ATW-512345XXXXXX4821-P1XY1234-BENGALURU
          13 | -1450 -1500 -1450 -1600   | POS 512345XXXXXX4821 INDIAN OIL
          15 | -2600 - -1800 -           | UPI-MEERA IYER-MEERA.IYER-1@OKSBI-SBIN0001234-{ref}-UPI
          17 | -2235 -1980 -2460 -2075   | UPI-BIGBASKET-BIGBASKET@YBL-YESB0YBLUPI-{ref}-GROCERIES
          20 | +1300 - +900 -            | UPI-ARJUN MEHTA-ARJUN.M@OKHDFCBANK-HDFC0001234-{ref}-UPI
          22 | -549                      | UPI-JIO PREPAID-JIO@CITIBANK-CITI0000001-{ref}-RECHARGE
          26 | - -20000 - -              | FD THROUGH MOBILE-{ref}:TEST PERSON
          28 | +412.35 +438.10 +451.60 - | INTEREST PAID`,
      },
      {
        type: 'card',
        name: 'Regalia credit card',
        last4: '9034',
        opening: '-8000',
        byHand: `
          5  | +8000 +7412 +9860 +8204   | Card bill paid, thank you
          7  | -649                      | Netflix
          10 | -1260 -980 -1745 -1130    | Swiggy
          12 | -2399 -4999 - -1899       | Amazon
          18 | -860 -640 -1120 -755      | Uber
          21 | -1500 -1200 -2300 -1650   | Starbucks
          25 | -744 -1392 -2390 -1000    | BookMyShow`,
      },
      {
        type: 'cash',
        name: 'Wallet',
        last4: null,
        opening: '1500',
        byHand: `
          11 | +3000                     | Cash from ATM
          12 | -450 -520 -380 -610       | Vegetables at the market
          16 | -1500                     | House help
          19 | -240 -310 -180 -260       | Auto rickshaw
          23 | -600 -450 -700 -500       | Haircut and tea`,
      },
    ],
  },
  {
    name: 'debt',
    situation: 'Little left each month. Owes on a credit card, a personal loan and a scooter loan.',
    agreesTo: [],
    answers: [
      india,
      {
        step: 'income',
        answer: { monthly: inr('48000'), frequency: 'monthly', stability: 'salaried' },
      },
      { step: 'household', answer: { dependants: 3, sharesCosts: false } },
      {
        step: 'fixed_costs',
        answer: {
          monthly: inr('23500'),
          breakdown: {
            housing: inr('14000'),
            utilities: inr('2500'),
            school_fees: inr('4500'),
            other: inr('2500'),
          },
          hasEmergencyFund: false,
        },
      },
      {
        step: 'debts',
        answer: {
          items: [
            { type: 'credit_card', outstanding: inr('139000'), annualRate: '42' },
            { type: 'personal_loan', outstanding: inr('310000'), annualRate: '16.5' },
            { type: 'vehicle_loan', outstanding: null, annualRate: null },
          ],
        },
      },
      {
        step: 'risk',
        answer: { answers: { horizon: 1, loss: 0, range: 1, experience: 0, cushion: 0 } },
      },
      { step: 'tax', answer: { regime: 'unsure' } },
    ],
    accounts: [
      {
        type: 'bank',
        name: 'SBI savings',
        last4: '1177',
        opening: '6240',
        statement: `
          1  | +48000                    | BY TRANSFER-NEFT*HDFC0000001*{ref}*ZENITH MOTORS SAL
          2  | -14000                    | TO TRANSFER-UPI/DR/{ref}/SURESH K/SBIN/suresh.k99/House rent
          3  | -9800                     | ACH D- BAJAJ FINANCE LTD-{ref}
          4  | -3900                     | ACH D- TVS CREDIT SERVICES-{ref}
          5  | -4500                     | TO TRANSFER-INB DELHI PUBLIC SCHOOL FEES
          6  | -7100                     | BIL/INFT/{ref}/Credit Card Payment
          7  | -3120 -2890 -3340 -2975   | TO TRANSFER-UPI/DR/{ref}/DMART/HDFC/dmart@hdfcb/Payme
          9  | -1240 -1105 -890 -930     | TO TRANSFER-INB TNEB CHENNAI
          12 | -1000 - -1500 -           | TO TRANSFER-UPI/DR/{ref}/NEHA GUP/HDFC/neha.gupta/UPI
          14 | -299                      | TO TRANSFER-UPI/DR/{ref}/Reliance Jio/CITI/jio@citiba/Recha
          16 | -1860 -640 -420 -780      | TO TRANSFER-UPI/DR/{ref}/APOLLO PHARMACY/HDFC/apollo@hdf/Payme
          18 | - +3000 - +4000           | BY TRANSFER-UPI/CR/{ref}/RAVI KUM/SBIN/ravi.kumar/UPI
          21 | -500                      | ATM WDL-ATM CASH 1234 ANNA SALAI CHENNAI
          24 | -590 - -590 -             | ACH RETURN CHARGES INCL GST`,
      },
      {
        type: 'card',
        name: 'SBI credit card',
        last4: '6650',
        opening: '-128500',
        byHand: `
          6  | +7100                     | Minimum amount paid
          8  | -2850 -3400 -2600 -3150   | DMart
          13 | -1999 - -3499 -           | Flipkart
          20 | -4497 -4580 -4655 -4720   | Finance charges
          22 | -950 -950 - -950          | Late payment fee`,
      },
      {
        type: 'loan',
        name: 'Personal loan',
        last4: '3308',
        opening: '-331800',
        byHand: `
          3  | +5238 +5310 +5383 +5457   | Principal part of the EMI`,
      },
    ],
  },
  {
    name: 'freelancer',
    situation:
      'Income comes in uneven lumps. Many payments, a good number of them without a category.',
    agreesTo: ['analytics'],
    answers: [
      india,
      {
        step: 'income',
        answer: { monthly: inr('110000'), frequency: 'irregular', stability: 'variable' },
      },
      { step: 'household', answer: { dependants: 1, sharesCosts: true } },
      {
        step: 'fixed_costs',
        answer: { monthly: inr('38000'), breakdown: null, hasEmergencyFund: true },
      },
      {
        step: 'debts',
        answer: {
          items: [{ type: 'home_loan', outstanding: inr('2450000'), annualRate: '8.65' }],
        },
      },
      {
        step: 'risk',
        answer: { answers: { horizon: 2, loss: 2, range: 1, experience: 2, cushion: 1 } },
      },
      { step: 'tax', answer: { regime: 'old' } },
    ],
    accounts: [
      {
        type: 'bank',
        name: 'ICICI current account',
        last4: '7702',
        opening: '214300',
        // The first month is history: listed, but not part of the balance.
        startsInMonth: 1,
        statement: `
          2  | -18400                    | ACH/LIC HOUSING FINANCE LTD/ICIC{ref}
          3  | +145000 - +62000 -        | NEFT-CITIN{ref}-LUMEN DESIGN STUDIO-INVOICE
          3  | -4200                     | UPI/KAVITA NAIR/kavita.nair@okaxis/UPI/AXIS BANK/{ref}
          4  | -1250 -1410 -980 -1330    | UPI/BIGBASKET/bigbasket@icici/Payment from Ph/ICICI Bank/{ref}
          5  | -699                      | UPI/ADOBE/adobe@hdfcbank/Monthly/HDFC BANK/{ref}
          6  | -350 -420 -280 -510       | UPI/IMRAN SHAIKH/imran.sk@okicici/UPI/ICICI Bank/{ref}
          7  | -2300 -1900 -2650 -2100   | UPI/SRI LAKSHMI PROVISION STORE/srilakshmi77@ybl/UPI/YES BANK/{ref}
          8  | -480 -390 -615 -450       | UPI/SWIGGY/swiggy@icici/Payment from Ph/ICICI Bank/{ref}
          9  | +18000 +24500 - +31000    | UPI/ROHAN DAS/rohan.das12@okhdfcbank/logo work/HDFC BANK/{ref}
          10 | -5000                     | ACH/GROWW MUTUAL FUND SIP/ICIC{ref}/{ref}
          11 | -900 -1200 -750 -1100     | UPI/VIKRAM JOSHI/vikramj@oksbi/UPI/STATE BANK/{ref}
          12 | -1680 -1540 -1220 -1190   | BIL/ONL/{ref}/BESCOM/Electricit/{ref}
          13 | - +88000 - +54000         | NEFT-HDFCN{ref}-VERTEX LABS LLP-INVOICE
          14 | -260 -340 -190 -275       | UPI/UBER INDIA/uberindia@hdfcbank/Trip/HDFC BANK/{ref}
          15 | - -22000 - -26000         | BIL/ONL/{ref}/INCOME TAX/ADVANCE TAX
          16 | -1500 -1500 -1800 -1500   | UPI/ANITA PAUL/anita.paul@okaxis/UPI/AXIS BANK/{ref}
          17 | -5000                     | ATM/CASH WDL/17/14:20:11/0
          18 | -2000                     | BIL/INFT/{ref}/Self transfer/TEST PERSON
          19 | -760 -820 -640 -905       | UPI/APOLLO PHARMACY/apollopharmacy@hdfcbank/UPI/HDFC BANK/{ref}
          20 | -3200 - -4100 -           | UPI/IKEA INDIA/ikea@icici/UPI/ICICI Bank/{ref}
          21 | -12500 - - -9800          | BIL/ONL/{ref}/HDFC LIFE/Premium
          22 | +400 - +650 +300          | UPI/PRIYA KULKARNI/priyak@okhdfcbank/dinner share/HDFC BANK/{ref}
          24 | -1100 -950 -1300 -1000    | UPI/KAVITA NAIR/kavita.nair@okaxis/UPI/AXIS BANK/{ref}
          26 | - -7450 - -               | UPI/IRCTC/irctc@hdfcbank/Tickets/HDFC BANK/{ref}
          27 | -30000 - - -              | ACH/ZERODHA BROKING LTD/ICIC{ref}`,
      },
      {
        type: 'wallet',
        name: 'Paytm wallet',
        last4: null,
        opening: '640',
        startsInMonth: 1,
        byHand: `
          18 | - +2000 +2000 +2000       | Added from bank
          19 | - -180 -240 -150          | Tea and snacks
          20 | - -900 -650 -720          | Metro card recharge
          23 | - -499 -499 -499          | Spotify`,
      },
    ],
    corrections: [['KAVITA NAIR', 'family_support']],
  },
];
