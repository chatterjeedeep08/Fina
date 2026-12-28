import type { CategoryId } from '@fina/domain';

/**
 * Statement lines with the category a person would pick, null where the line
 * does not say. Every name, number and UPI ID of a person or small shop is
 * made up. HDFC's and Federal's formats have been checked against their PDFs; the others
 * follow published examples and have not been checked against one.
 */
const sample = `
HDFC | out | food_delivery | UPI-SWIGGY LTD-SWIGGYUPI@AXB-UTIB0000100-··1111-PAY FOR INTENT
HDFC | out | dining | UPI-SWIGGY DINERS-SWIGGYDINEIN@ICICI-ICIC0DC0099-··1112-PAID VIA CRED
HDFC | out | food_delivery | UPI-ZOMATO LIMITED-ZOMATO-ORDER@PTYBL-YESB0PTMUPI-··1113-ZOMATO PAYMENT
HDFC | out | groceries | UPI-BLINKIT-BLINKIT.PAYU@HDFCBANK-HDFC0MERUPI-··1114-UPIINTENT
HDFC | out | groceries | UPI-SRI LAKSHMI PROVISION ST-Q··2201@YBL-YESB0YBLUPI-··1115-PAID VIA CRED
HDFC | out | dining | UPI-HOTEL ANAND BHAVAN-PAYTMQR··2202@PTYS-YESB0PTMUPI-··1116-NO REMARKS
HDFC | out | null | UPI-MEERA IYER-MEERA.IYER-1@OKSBI-SBIN0001234-··1117-UPI
HDFC | out | rent | UPI-GOPAL RAO-GOPALRAO55@OKICICI-ICIC0001234-··1118-DECEMBER RENT
HDFC | in | null | UPI-ARJUN MEHTA-ARJUN.M@OKHDFCBANK-HDFC0001234-··1119-UPI
HDFC | in | refund | UPI-NPCI BHIM-BHIMCASHBACK@HDFCBANK-HDFC0MERUPI-··1120-BHIMCASHBACK
HDFC | in | salary | NIMBUS SOFTWARE SALARY NOVEMBER 2026
HDFC | in | salary | NEFT CR-CITI0000001-NIMBUS SOFTWARE PVT LTD-ASHA VERMA-NOV SAL-··1121
HDFC | in | interest | INTEREST PAID TILL 31-DEC-2026
HDFC | in | refund | NEFT CR-SBIN0000001-ITDTAX REFUND 2026-27-ASHA VERMA-··1122
HDFC | out | cash | NWD-··3301-S1AB1234-PUNE
HDFC | out | cash | ATW-··3301-P1XY1234-PUNE
HDFC | out | shopping | POS ··3301 WESTSIDE UNIT OF
HDFC | out | shopping | POS ··3301 DECATHLON SPORTS
HDFC | out | fuel | POS ··3301 BALAJI FILLING STATION
HDFC | out | bank_fees | .DC INTL POS TXN MARKUP+ST 011226 011226 -MIR··1123
HDFC | out | bank_fees | DEBIT CARD ANNUAL FEE-DEC-2026
HDFC | out | vehicle_loan | ACH D- TVS CREDIT SERVICES-··1124
HDFC | out | mutual_funds | ACH D- INDIAN CLEARING CORP-··1125
HDFC | out | deposits | FD THROUGH MOBILE-··1126:ASHA VERMA
HDFC | out | card_payment | UPI-CRED CLUB-CRED.CLUB@AXISB-UTIB0000114-··1127-PAYMENT ON CRED
HDFC | out | insurance | ACH D- LIC OF INDIA-··1128
HDFC | out | null | IMPS-··1129-RAHUL SEN-SBIN-··4401-UPI
HDFC | in | investment_payout | FT- ··1130 - HDFC MUTUAL FUND REDEMPTION A/C
HDFC | out | outings | UPI-BOOKMYSHOW-PAYTM-1234567@PTYBL-YESB0PTMUPI-··1131-TICKETS
HDFC | out | medical | UPI-JANATA MEDICALS-Q··2203@YBL-YESB0YBLUPI-··1132-PAID VIA CRED
Federal | out | shopping | UPIOUT/··5101/decathlon.paytm@hdfcbank/UPI/0000
Federal | out | null | UPIOUT/··5102/paytm.s1abcde@pty/UPI/0000
Federal | in | null | UPI IN/··5103/rohan.das12-1@okhdfcbank/UPI/0000
Federal | out | travel | UPIOUT/··5104/redbus32.rzp@hdfcbank/redBus/0000
Federal | out | card_payment | UPIOUT/··5105/cred.club@axisb/payment on/0000
Federal | out | own_transfer | IFN/ABCD2026110100000 Transfer to pot
Federal | in | interest | SBINT:27-09-2026 to 26-12-2026[1]
Federal | out | bank_fees | CHRG/DEBIT CARD AMC/XX1234/FY026
Federal | out | food_delivery | UPIOUT/··5106/swiggyupi@axb/Pay for In/0000
Federal | out | subscriptions | UPIOUT/··5107/netflixupi.payu@hdfcbank/Monthly/0000
ICICI | out | food_delivery | UPI/SWIGGY/swiggy@icici/Payment from Ph/ICICI Bank/··6101
ICICI | out | shopping | UPI/··6102/Payment from Ph/flipkart.payu@icici/ICICI Bank
ICICI | out | cab | UPI/UBER INDIA/uberindia@hdfcbank/Trip/HDFC BANK/··6103
ICICI | out | null | UPI/KAVITA NAIR/kavita.nair@okaxis/UPI/AXIS BANK/··6104
ICICI | out | mutual_funds | ACH/GROWW MUTUAL FUND SIP/ICIC··6105/··6106
ICICI | out | home_loan | ACH/LIC HOUSING FINANCE LTD/ICIC··6107
ICICI | in | salary | NEFT-CITIN··6108-ORBIT TECHNOLOGIES-SALARY NOV
ICICI | out | cash | ATM/CASH WDL/02-12-26/14:20:11/0
ICICI | in | interest | ··6109:Int.Pd:30-09-2026 to 30-12-2026
ICICI | out | electricity | BIL/ONL/··6110/BESCOM/Electricit/··6111
ICICI | out | card_payment | BIL/INFT/··6112/Credit Card Payment
ICICI | out | dining | VPS/BARISTA COFFE/20261203/··6113/0
ICICI | out | groceries | IPS/DMART READY/20261204/··6114/0
ICICI | out | insurance | BIL/ONL/··6115/HDFC LIFE/Premium
ICICI | out | own_transfer | BIL/INFT/··6116/Self transfer/ASHA VERMA
SBI | out | travel | TO TRANSFER-UPI/DR/··7101/IRCTC WE/YESB/paytm-1234@p/UPI--
SBI | out | mobile | TO TRANSFER-UPI/DR/··7102/Reliance Jio/CITI/jio@citiba/Recha--
SBI | out | null | TO TRANSFER-UPI/DR/··7103/SURESH K/SBIN/suresh.k99/UPI--
SBI | in | null | BY TRANSFER-UPI/CR/··7104/NEHA GUP/HDFC/neha.gupta/UPI--
SBI | out | groceries | TO TRANSFER-UPI/DR/··7105/BIGBASKE/HDFC/bigbasket@/Payme--
SBI | out | cash | ATM WDL-ATM CASH 1234 MG ROAD PUNE--
SBI | in | interest | CREDIT INTEREST--
SBI | in | salary | BY TRANSFER-NEFT*HDFC0000001*··7106*ZENITH MOTORS SAL NOV--
SBI | out | bank_fees | ATM CARD ANNUAL FEE 2026-27
SBI | out | ppf | TO TRANSFER-INB PPF DEPOSIT--
SBI | out | electricity | TO TRANSFER-INB TNEB CHENNAI--
SBI | out | nps | TO TRANSFER-INB NPS TRUST CONTRIBUTION--
SBI | out | dining | by debit card-SBIPOS··7107UDUPI UPAHAR PUNE--
SBI | in | refund | BY TRANSFER-UPI/REV/··7108--
SBI | out | education | TO TRANSFER-INB DELHI PUBLIC SCHOOL FEES--
Axis | out | groceries | UPI/P2M/··8101/ZEPTO MARKETPLACE/Payment/AXIS BANK
Axis | out | null | UPI/P2A/··8102/VIKRAM JOSHI/UPI/STATE BANK
Axis | in | null | UPI/P2A/··8103/ANITA PAUL/HDFC BANK/dinner
Axis | out | dining | UPI/P2M/··8104/CHAAYOS/Pay/YES BANK
Axis | out | fuel | POS/BHARAT PETROLEUM/PUNE/031226/12:01
Axis | out | cash | ATM-CASH-AXIS/ABCD1234/··8105/PUNE
Axis | in | salary | NEFT/CITIN··8106/VERTEX LABS LLP/SALARY
Axis | in | interest | SB:··8107:Int.Pd:01-10-2026 to 31-12-2026
Axis | out | bank_fees | Consolidated Charges for A/c
Axis | out | stocks | NACH-DR-ZERODHA BROKING LTD-··8108
Axis | out | broadband | UPI/P2M/··8109/ACT FIBERNET/Bill/HDFC BANK
Axis | out | personal_care | UPI/P2M/··8110/GLOW UNISEX SALON/Pay/YES BANK
Axis | out | shopping | ECOM PUR/AMAZON/MUMBAI/041226/10:10
Axis | out | loan_repayment | ACH-DR-BAJAJ FINANCE LTD-··8111
Axis | in | refund | UPI/REFUND/··8112/MYNTRA
Kotak | out | shopping | UPI/MYNTRA/··9101/Payment
Kotak | out | null | UPI/PRIYA KULKARNI/··9102/UPI
Kotak | in | null | UPI/IMRAN SHAIKH/··9103/trip share
Kotak | out | public_transport | UPI/DELHI METRO RAIL/··9104/Recharge
Kotak | out | medical | UPI/APOLLO PHARMACY/··9105/UPI
Kotak | in | salary | NEFT CITIN··9106 LUMEN DESIGN STUDIO SALARY
Kotak | out | cash | ATL/··9107/PUNE/031226/18:20
Kotak | out | cash | ATW/··9107/KIOSK PUNE/031226/18:20
Kotak | out | shopping | PCD/··9108/IKEA INDIA/PUNE031226/12:20
Kotak | in | interest | Int.Pd:··9109:01-10-2026 to 31-12-2026
Kotak | out | bank_fees | Chrg: Debit Card Annual Fee ··9110
Kotak | out | outings | UPI/PVR INOX/··9111/UPI
Kotak | out | fitness | UPI/IRON TEMPLE GYM/··9112/Monthly
Kotak | out | vehicle_upkeep | UPI/FASTAG RECHARGE/··9113/UPI
Kotak | out | giving | UPI/AKSHAYA PATRA/··9114/Donation
`;

export interface Labelled {
  bank: string;
  amountMinor: bigint;
  category: CategoryId | null;
  description: string;
}

export const labelled: Labelled[] = sample
  .trim()
  .split('\n')
  .map((line) => {
    const [bank = '', side, category, description = ''] = line.split(' | ');
    return {
      bank,
      amountMinor: side === 'in' ? 100n : -100n,
      category: category === 'null' ? null : (category as CategoryId),
      description,
    };
  });
