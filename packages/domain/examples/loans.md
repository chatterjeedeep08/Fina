# Loans and prepayment

The EMI is `P × r × (1 + r)^n ÷ ((1 + r)^n − 1)`, where `r` is the yearly rate divided by 12. It is rounded to the paisa, and so is each month's interest. The last payment clears what rounding leaves.

Checked with `PMT` in LibreOffice Calc, and with a sheet that has one row per month: `interest = ROUND(balance × rate / 1200, 2)`, `balance = balance + interest − payment`.

## L1: ₹5,00,000 at 10% for 60 months

- r = 10 ÷ 1200 = 0.00833333, (1 + r)^60 = 1.64530893
- EMI = 5,00,000 × 0.00833333 × 1.64530893 ÷ 0.64530893 = ₹10,623.52
- Month 1: interest 5,00,000 × 0.00833333 = ₹4,166.67, principal 10,623.52 − 4,166.67 = ₹6,456.85, balance ₹4,93,543.15
- Last payment ₹10,623.70. Total interest 59 × 10,623.52 + 10,623.70 − 5,00,000 = ₹1,37,411.38

## L2: ₹30,00,000 at 8.5% for 240 months

- `PMT(8.5/1200, 240, -3000000)` = ₹26,034.70
- Last payment ₹26,032.77. Total interest 239 × 26,034.70 + 26,032.77 − 30,00,000 = ₹32,48,326.07

## L3: ₹1,20,000 with no interest for 12 months

- 1,20,000 ÷ 12 = ₹10,000 a month, no interest

The next three start from L2.

## P1: ₹5,00,000 with the 12th EMI, to finish sooner

- Interest in the first 12 months: ₹2,52,709.49
- The EMI stays ₹26,034.70. The loan ends in month 167 instead of 240, 73 months sooner
- Interest after month 12: ₹15,81,871.01. In all ₹18,34,580.50
- Saved: 32,48,326.07 − 18,34,580.50 = ₹14,13,745.57

## P2: the same, to pay less a month

- `PMT` on the balance after the lump sum, over the 228 months left: ₹21,607.47
- Interest after month 12: ₹24,86,209.25. In all ₹27,38,918.74
- Saved: 32,48,326.07 − 27,38,918.74 = ₹5,09,407.33

## P3: ₹5,000 more every month

- Paying 26,034.70 + 5,000 = ₹31,034.70 ends the loan in month 164, 76 months sooner
- Total interest ₹20,75,271.02, so ₹11,73,055.05 is saved
