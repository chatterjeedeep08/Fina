import { strToU8, zipSync } from 'fflate';
import { describe, expect, test } from 'vitest';
import { utils, write } from 'xlsx';
import { excelFile, numberCell, textCell } from '../test/excel';
import { parseSeparated, readRows } from './read-file';

const read = (text: string) => readRows(strToU8(text));

describe('text files', () => {
  test('quotes, blank lines and either kind of line end', () => {
    expect(parseSeparated('a,"b ""x"", c"\r\n\n"1,234.00",\n"two\nlines",5" pipe', ',')).toEqual([
      ['a', 'b "x", c'],
      [''],
      ['1,234.00', ''],
      ['two\nlines', '5" pipe'],
    ]);
  });

  test('a quote that is never closed does not hang', () => {
    expect(parseSeparated('a,"b\nc', ',')).toEqual([['a', 'b\nc']]);
  });

  test.each([
    ['\t', 'Address\t: 1, Park St, Kolkata\n'],
    [';', ''],
    ['|', 'Name, address, city\n'],
    [',', '\n\n'],
  ])('finds the separator %j', async (s, before) => {
    const amount = s === ',' ? '"1,234.00"' : '1,234.00';
    const line = (...cells: string[]) => cells.join(s) + '\n';
    const rows = await read(
      before + line('Date', 'Details', 'Dr', 'Cr') + line('1/12/26', 'x', amount, '').repeat(3),
    );
    expect(rows.at(-1)).toEqual(['1/12/26', 'x', '1,234.00', '']);
  });

  test('UTF-8 with a mark, UTF-16 and Windows text', async () => {
    expect(await read('\ufeffDate,₹\n')).toEqual([['Date', '₹']]);
    expect(await readRows(Buffer.from('\ufeffa,é\n', 'utf16le'))).toEqual([['a', 'é']]);
    expect(await readRows(Buffer.from('a,é\n', 'latin1'))).toEqual([['a', 'é']]);
  });
});

describe('Excel files', () => {
  test('dates, exact numbers and text', async () => {
    const file = excelFile(
      `<row r="2">${numberCell('A2', '46361', 1)}${textCell('B2', ' Tea &amp; toast ')}${numberCell('C2', '20.300000000000001')}</row>` +
        `<row r="4">${numberCell('C4', '123456789012.34')}</row>`,
    );
    expect(await readRows(file)).toEqual([
      ['', '', ''],
      ['2026-12-05', 'Tea & toast', '20.3'],
      ['', '', ''],
      ['', '', '123456789012.34'],
    ]);
  });

  test.each([
    ['a cell in the last row and column', excelFile(textCell('XFD1048576', 'x'))],
    ['the same, disguised', excelFile(textCell('XFD&#49;048576', 'x'))],
    [
      'a file that unpacks to 60 MB',
      zipSync({ 'xl/workbook.xml': new Uint8Array(60 * 1024 * 1024) }),
    ],
  ])('refuses %s before reading it', async (_, file) => {
    await expect(readRows(file)).rejects.toMatchObject({ code: 'FILE_TOO_LONG' });
  });
});

describe('old Excel files', () => {
  const xls = (rows: unknown[][], date1904 = false) => {
    const book = utils.book_new(utils.aoa_to_sheet([['Notes']]), 'Notes');
    const sheet = utils.aoa_to_sheet(rows);
    for (const at of ['A2', 'A4']) {
      const cell = sheet[at] as { z: string } | undefined;
      if (cell) cell.z = 'dd/mm/yy';
    }
    utils.book_append_sheet(book, sheet, 'Statement');
    book.Workbook = { ...book.Workbook, WBProps: { date1904 } };
    return new Uint8Array(write(book, { type: 'buffer', bookType: 'biff8' }) as Buffer);
  };

  test('the fullest sheet, with dates, exact numbers, text and blank lines', async () => {
    const rows = [['Date', 'Details', 'Out'], [46361, ' Tea ', 20.1 + 0.2], [], [46362.99, 'x', 5]];
    expect(await readRows(xls(rows))).toEqual([
      ['Date', 'Details', 'Out'],
      ['2026-12-05', 'Tea', '20.3'],
      [],
      ['2026-12-06', 'x', '5'],
    ]);
  });

  test('dates counted from 1904, as on old Macs', async () => {
    expect((await readRows(xls([['Date'], [46361 - 1462]], true)))[1]).toEqual(['2026-12-05']);
  });
});

const container = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
test.each([
  ['FILE_NOT_READ', Uint8Array.from(container)],
  [
    'FILE_LOCKED',
    Buffer.concat([Buffer.from(container), Buffer.from('EncryptedPackage', 'utf16le')]),
  ],
  ['FILE_NOT_READ', strToU8('%PDF-1.7')],
  ['FILE_NOT_READ', strToU8('<html><table></table></html>')],
  ['FILE_NOT_READ', Uint8Array.from([0x50, 0x4b, 3, 4, 9, 9])],
  ['FILE_NOT_READ', zipSync({ 'word/document.xml': strToU8('<a/>') })],
  ['FILE_TOO_LONG', strToU8('a,b\n'.repeat(10_001))],
])('%s', async (code, bytes) => {
  await expect(readRows(bytes)).rejects.toMatchObject({ code });
});
