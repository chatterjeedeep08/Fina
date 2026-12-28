# Saving

Each month's saving goes in at the start of the month and earns interest for that month. Where nothing else is said, a month's interest is a twelfth of the yearly rate.

Checked in LibreOffice Calc: `FV` and `NPER` with payments at the start of the period, and a row per month where each month is rounded.

## Months to a target

- **M1**: ₹50,000 to ₹3,00,000 at ₹15,000 a month, no interest. 2,50,000 ÷ 15,000 = 16.67, so 17 months
- **M2**: the same at 6%. `NPER(6/1200, -15000, -50000, 300000, 1)` = 15.72, so 16 months. The sheet ends on ₹3,04,613.10
- **M3**: ₹10,00,000 from nothing at ₹25,000 a month and 7%. `NPER(7/1200, -25000, 0, 1000000, 1)` = 35.87, so 36 months. The sheet ends on ₹10,04,075.67

## Projections

- **S1**: ₹1,00,000 plus ₹10,000 a month for 10 years at 8%, prices rising 4% a year. `FV(8/1200, 120, -10000, -100000, 1)` = ₹20,63,620.78. In today's prices ÷ 1.04^10 = ₹13,94,108.26
- **S2**: ₹10,000 a month, 10% more each year, for 3 years at 12%, prices rising 6%. Months at ₹10,000, ₹11,000, then ₹12,100. `FV` year by year: ₹1,28,093.28, ₹2,85,241.32, ₹4,76,409.93. In today's prices ₹4,00,002.97. Put in: 12 × (10,000 + 11,000 + 12,100) = ₹3,97,200
- **S3**: ₹2,00,000 left alone for 5 years at 7%, prices rising 5%. 2,00,000 × (1 + 7/1200)^60 = ₹2,83,525.05. In today's prices ₹2,22,149.30

## SIP

- **V1**: ₹10,000 a month at 12% for 120 months. `FV(12/1200, 120, -10000, 0, 1)` = ₹23,23,390.76. [Shriram Finance](https://www.shriramfinance.in/calculators/articles/10000-sip-for-10-years) gives ₹23.23 lakh
- **V2**: ₹5,000 a month at 10% for 180 months: ₹20,89,621.33
- **V3**: ₹2,500 a month at 0% for 24 months: ₹60,000

## Recurring deposit

`R × ((1 + i)^n − 1) ÷ (1 − (1 + i)^(−1/3))`, with `i` the rate for a quarter and `n` the number of quarters. [TJSB Sahakari Bank](https://www.tjsb.bank.in/assets/images/pages_pdf/interest-rates/METHOD-OF-CALCULATION-OF-INTEREST-ON-DEPOSITS.pdf) publishes this formula.

- **R1**: ₹5,000 a month at 6.7% for 60 months: ₹3,56,829.14
- **R2**: ₹10,000 a month at 6.7% for 60 months: ₹7,13,658.29
- **R3**: ₹2,000 a month at 7% for 12 months: ₹24,924.26
- **R4**: ₹1,000 a month at 6% for 24 months with half-yearly interest, so 6 months to a period: ₹25,539.24

R1 and R2 are the post office's five-year deposit. [Published figures](https://zeebiz.com/personal-finance/news-post-office-rd-interest-rate-2024-calculator-deposit-and-maturity-amount-on-rs-10000-15-20-5-monthly-instalment-guaranteed-return-small-savings-scheme-292671) are ₹3,56,830 and ₹7,13,659, in whole rupees and less than a rupee higher.

## Savings rate

- **K1**: earned ₹80,000, spent ₹62,000. 18,000 ÷ 80,000 = 22.5%
- **K2**: earned ₹45,000, spent ₹52,000. −7,000 ÷ 45,000 = −15.56%
- **K3**: earned ₹60,000, spent ₹40,000. 20,000 ÷ 60,000 = 33.33%
- **K4**: earned nothing, spent ₹5,000. No rate
