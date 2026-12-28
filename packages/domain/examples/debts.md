# Clearing debts

Every month each debt gains `ROUND(balance × rate / 1200, 2)` in interest and gets its minimum. What is left of the budget goes to the first debt in the order, then the next. Avalanche goes by highest rate, snowball by smallest balance.

Checked with one LibreOffice Calc sheet for each plan, with a row per month.

## D1: ₹20,000 a month

| Debt          | Balance   | Rate | Minimum |
| ------------- | --------- | ---- | ------- |
| Card          | ₹80,000   | 36%  | ₹4,000  |
| Personal loan | ₹2,00,000 | 14%  | ₹6,000  |
| Bike loan     | ₹40,000   | 10%  | ₹2,000  |

First month, avalanche: the card gains 80,000 × 3% = ₹2,400. The minimums take 12,000, so the card gets 4,000 + 8,000 = ₹12,000 and is down to ₹70,400.

| Plan          | Card                 | Personal loan        | Bike loan           | Interest in all |
| ------------- | -------------------- | -------------------- | ------------------- | --------------- |
| Avalanche     | month 8, ₹10,633.58  | month 18, ₹27,869.28 | month 19, ₹3,796.54 | ₹42,299.40      |
| Snowball      | month 10, ₹17,109.78 | month 19, ₹30,244.42 | month 5, ₹854.37    | ₹48,208.57      |
| Minimums only | month 31, ₹43,995.73 | month 43, ₹54,756.83 | month 22, ₹3,939.50 | ₹1,02,692.06    |

Against minimums only, avalanche saves ₹60,392.66 and snowball ₹54,483.49.

## D2: ₹15,000 a month

A is ₹1,50,000 at 42% with a minimum of ₹7,500. B is ₹60,000 at 12% with a minimum of ₹3,000.

| Plan          | A                      | B                   | Interest in all |
| ------------- | ---------------------- | ------------------- | --------------- |
| Avalanche     | month 17, ₹50,741.15   | month 18, ₹6,892.03 | ₹57,633.18      |
| Snowball      | month 19, ₹68,304.55   | month 9, ₹2,857.16  | ₹71,161.71      |
| Minimums only | month 35, ₹1,12,483.46 | month 23, ₹7,280.89 | ₹1,19,764.35    |

## D3: one loan of ₹1,00,000 at 18%

- ₹5,000 a month: 24 months, ₹19,782.72 interest
- ₹8,000 a month: 14 months, ₹11,572.52 interest
