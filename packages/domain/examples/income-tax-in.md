# Income tax, India, 2026-27

The rates and limits are in `packages/jurisdictions/src/in/rules.ts`, with their sources. Worked out by hand for people under 60 unless it says otherwise.

Income is rounded to ten rupees, and so is the final tax ([section 516](https://www.incometaxindia.gov.in/w/section-516-3), once 288A and 288B). Cess is 4% of tax plus surcharge.

## T1: a salary of ₹12,75,000

- New: 12,75,000 − 75,000 = ₹12,00,000. Tax 4,00,000 × 5% + 4,00,000 × 10% = ₹60,000, all of it rebated. **₹0**
- Old: 12,75,000 − 50,000 = ₹12,25,000. Tax 12,500 + 1,00,000 + 2,25,000 × 30% = ₹1,80,000. With cess **₹1,87,200**

## T2: a salary of ₹12,85,000, new regime

- Taxable ₹12,10,000. Tax 60,000 + 10,000 × 15% = ₹61,500
- That may not exceed the ₹10,000 above the ₹12,00,000 limit, so ₹51,500 is rebated
- 10,000 + 4% = **₹10,400**. [All India ITR](https://www.allindiaitr.com/marginal-relief-income-above-12-lakh) has the same ₹61,500, ₹51,500 and ₹10,000

## T3: a salary of ₹15,00,000, ₹40,000 of interest, and deductions

Spent: ₹2,00,000 on savings (limit ₹1,50,000), ₹20,000 on own health insurance, ₹60,000 on that of parents over 60 (limit ₹50,000), and ₹2,00,000 of home loan interest.

- Old: 15,40,000 − 50,000 − 4,20,000 = ₹10,70,000. Tax 12,500 + 1,00,000 + 70,000 × 30% = ₹1,33,500. With cess **₹1,38,840**, which is 9.02% of 15,40,000
- New: 15,40,000 − 75,000 = ₹14,65,000. Tax 60,000 + 2,65,000 × 15% = ₹99,750. With cess **₹1,03,740**
- The new regime is ₹35,100 lower

## T4: ₹51,00,000, not from a salary

- New: tax 3,00,000 + 27,00,000 × 30% = ₹11,10,000. A 10% surcharge would be ₹1,11,000
- On ₹50,00,000 the tax is ₹10,80,000 and there is no surcharge. ₹1,00,000 more income may add at most ₹1,00,000, so tax and surcharge stop at ₹11,80,000 and the surcharge at ₹70,000
- 11,80,000 + 4% = **₹12,27,200**, the same as in [ClearTax's example](https://cleartax.in/s/marginal-relief-surcharge)
- Old: tax 1,12,500 + 41,00,000 × 30% = ₹13,42,500, stopped at 13,12,500 + 1,00,000 = ₹14,12,500. With cess **₹14,69,000**

## T5: ₹6,00,00,000, not from a salary

- New: tax 3,00,000 + 5,76,00,000 × 30% = ₹1,75,80,000. Surcharge 25% = ₹43,95,000. With cess **₹2,28,54,000**
- Old: tax 1,12,500 + 5,90,00,000 × 30% = ₹1,78,12,500. Surcharge 37% = ₹65,90,625. With cess **₹2,53,79,250**

## T6: ₹6,00,000 by age, old regime, before cess

- Under 60: 12,500 + 1,00,000 × 20% = ₹32,500
- 60 to 79: 2,00,000 × 5% + 1,00,000 × 20% = ₹30,000
- 80 and over: 1,00,000 × 20% = ₹20,000
