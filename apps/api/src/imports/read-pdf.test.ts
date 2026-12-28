import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { endAt, pdfFile } from '../test/pdf';
import { readRows } from './read-file';
import { readPdf } from './read-pdf';

type Placed = Parameters<typeof pdfFile>[0][number];

const headings = (y: number): Placed[] => [
  [30, y, 'Date'],
  [100, y, 'Narration'],
  [endAt(400, 'Withdrawal'), y, 'Withdrawal'],
  [endAt(480, 'Deposit'), y, 'Deposit'],
  [endAt(570, 'Balance'), y, 'Balance'],
];
const amounts = (y: number, out: string, into: string, balance: string): Placed[] =>
  (
    [
      [400, out],
      [480, into],
      [570, balance],
    ] as const
  ).flatMap(([x, text]): Placed[] => (text === '' ? [] : [[endAt(x, text), y, text]]));
const names = ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'];

describe('tables in PDFs', () => {
  test('wrapped descriptions, totals, page ends and an address above', async () => {
    const file = pdfFile(
      [
        [30, 40, 'A PERSON, 12 SOME STREET'],
        [30, 50, 'Statement from 01/12/2026 to 31/12/2026'],
        ...headings(80),
        [30, 100, '01/12/26'],
        [100, 100, 'UPI-TEA STALL-634512'],
        ...amounts(100, '20.00', '', '980.00'),
        [100, 110, '345678-PAYMENT'],
        [30, 120, '02/12/26'],
        [100, 120, 'SALARY'],
        ...amounts(120, '', '50,000.00', '50,980.00'),
        [250, 780, 'Page 1 of 2'],
      ],
      [
        ...headings(40),
        [30, 60, '03/12/26'],
        [100, 60, 'RENT'],
        ...amounts(60, '5,000.00', '', '45,980.00'),
        [100, 80, 'Closing balance'],
        ...amounts(80, '', '', '45,980.00'),
      ],
    );
    expect(await readRows(file)).toEqual([
      names,
      ['01/12/26', 'UPI-TEA STALL-634512345678-PAYMENT', '20.00', '', '980.00'],
      ['02/12/26', 'SALARY', '', '50,000.00', '50,980.00'],
      ['03/12/26', 'RENT', '5,000.00', '', '45,980.00'],
      ['', 'Closing balance', '', '', '45,980.00'],
    ]);
  });

  test('text cut every 40 letters, lines as far apart as rows, and rows cut by a page end', async () => {
    const made = [
      'UPI-GREEN GROCERS-GREENGROCERS@ABCDE-ABCD0000001-600000000001-MONTHLY BASKET',
      'UPI-CORNER BAKERY-CORNERBAKERY.12345@ABCDE-ABCD0000002-600000000002-BREAD',
      'SHORT ONE',
      'UPI-BLUE CABS PRIVATE-BLUECABSRIDES@ABCDE-ABCD0000003-600000000003-RIDE HOME',
      'UPI-CITY LIBRARY-LIBRARYFEES@ABCDE-ABCD0000004-600000000004-YEARLY FEE',
    ];
    const pages: Placed[][] = [headings(100)];
    let y = 100;
    made.forEach((text, i) => {
      (text.match(/.{1,40}/g) ?? []).forEach((part, n) => {
        y += 17;
        // The fourth one starts on the first page and ends on the second.
        if ((i === 3 && n === 1) || y > 400) {
          pages.push([[30, 60, 'From : 01/12/2026 To : 31/12/2026']]);
          y = 117;
        }
        const page = pages.at(-1);
        page?.push([100, y, part.trim()]);
        if (n === 0) page?.push([30, y, '01/12/26'], ...amounts(y, '20.00', '', '980.00'));
      });
    });
    // A page that starts with a row shows where tables start.
    pages.push([[30, 117, '02/12/26'], [100, 117, 'LAST'], ...amounts(117, '20.00', '', '960.00')]);
    const wide = pages.map((page) =>
      page.map(([x, at, text]): Placed => [x > 100 ? x + 80 : x, at, text]),
    );
    const rows = await readRows(pdfFile(...wide));
    expect(rows.slice(1).map((row) => row[1])).toEqual([...made, 'LAST']);
  });

  test('a year under its day, and headings on two lines', async () => {
    const file = pdfFile([
      [30, 80, 'Txn'],
      [30, 89, 'Date'],
      ...headings(80).slice(1),
      ...['1 Dec', '2 Dec'].flatMap((day, i): Placed[] => [
        [30, 110 + i * 30, day],
        [30, 119 + i * 30, '2026'],
        [100, 110 + i * 30, 'TEA'],
        ...amounts(110 + i * 30, '20.00', '', '900.00'),
      ]),
    ]);
    expect((await readRows(file)).slice(0, 2)).toEqual([
      ['Txn Date', ...names.slice(1)],
      ['1 Dec 2026', 'TEA', '20.00', '', '900.00'],
    ]);
  });

  test('typewriter text, with columns set by spaces', async () => {
    const file = pdfFile([
      [20, 50, 'Date        Particulars            Debit      Credit     Balance'],
      [20, 60, '-'.repeat(64)],
      [20, 70, '01-12-2026  TEA STALL              20.00                 980.00'],
      [20, 80, '02-12-2026  SALARY                          50,000.00  50,980.00'],
    ]);
    expect((await readRows(file)).slice(1)).toEqual([
      ['01-12-2026', 'TEA STALL', '20.00', '', '980.00'],
      ['02-12-2026', 'SALARY', '', '50,000.00', '50,980.00'],
    ]);
  });

  test('without headings the columns are still there to choose from', async () => {
    const file = pdfFile([
      [30, 50, '01/12/2026'],
      [100, 50, 'TEA'],
      ...amounts(50, '20.00', '', '980.00'),
    ]);
    expect(await readRows(file)).toEqual([
      ['', '', '', ''],
      ['01/12/2026', 'TEA', '20.00', '980.00'],
    ]);
  });
});

describe('PDFs with a password', () => {
  // Made with reportlab: dates centred beside wrapped descriptions.
  const locked = readFileSync(new URL('../test/locked-statement.pdf', import.meta.url));

  test('the right one opens it', async () => {
    const rows = await readRows(locked, 'test1234');
    expect(rows.map((row) => row.slice(2, 6))).toEqual([
      [
        'Transaction Date',
        'Transaction Remarks',
        'Withdrawal Amount (INR)',
        'Deposit Amount (INR)',
      ],
      [
        '01/10/2026',
        'UPI-SWIGGY LIMITED-SWIGGY.STORES@AX B-UTIB0000100-634512345678-PAYMENT FRO M PHONE',
        '959.47',
        '0.0',
      ],
      ['01/10/2026', 'ATM WDL PARK STREET KOLKATA', '430.60', '0.0'],
      ['02/10/2026', 'UPI-BLINKIT-BLINKIT@ICICI-634598765432-GR OCERY', '1,596.31', '0.0'],
      ['02/10/2026', 'ACH D- LIC PREMIUM-0012345678901', '636.79', '0.0'],
      ['03/10/2026', 'POS 4111XXXXXXXX1234 BIG BAZAAR', '284.73', '0.0'],
      [
        '03/10/2026',
        'NEFT CR-CITI0000004-ACME SOFTWARE PVT LTD-SALARY-CITIN26123456789',
        '0.0',
        '85,000.00',
      ],
      ['', '', '', ''],
    ]);
  });

  test.each([
    [undefined, 'PDF_LOCKED'],
    ['wrong', 'PDF_WRONG_PASSWORD'],
  ])('with %s it stays shut', async (password, code) => {
    await expect(readRows(locked, password)).rejects.toMatchObject({ code });
  });
});

test.each([
  ['PDF_SCANNED', pdfFile([])],
  ['FILE_NOT_READ', pdfFile([[30, 50, 'Dear customer, thank you']])],
  ['FILE_NOT_READ', Buffer.from('%PDF-1.7 and nothing else')],
])('%s', async (code, bytes) => {
  await expect(readRows(bytes)).rejects.toMatchObject({ code });
});

test('a small PDF that unpacks to far more is stopped', { timeout: 30_000 }, async () => {
  const [before = '', after = ''] = Buffer.from(pdfFile([[0, 0, 'cut']]))
    .toString('latin1')
    .split(/<<\/Length \d+>>stream[\s\S]*?endstream/);
  // 200 KB that hold millions of pieces of text.
  const text = Buffer.alloc(64 * 1024 * 1024, 'BT /F 8 Tf (abc) Tj ET\n');
  const packed = deflateSync(text, { level: 9 });
  const file = Buffer.concat([
    Buffer.from(before, 'latin1'),
    Buffer.from(`<</Length ${String(packed.length)}/Filter/FlateDecode>>stream\n`),
    packed,
    Buffer.from(`\nendstream${after}`, 'latin1'),
  ]);
  // A lower limit than the real one, so the test does not hold up the others for long.
  await expect(readPdf(file, undefined, 100)).rejects.toMatchObject({ code: 'FILE_TOO_LONG' });
});
