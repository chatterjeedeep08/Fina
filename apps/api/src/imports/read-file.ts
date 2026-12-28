import { MAX_FILE_LINES } from '@fina/contracts';
import { unzipSync } from 'fflate';
import readXlsx, {
  InvalidInputError,
  InvalidSpreadsheetError,
} from 'read-excel-file/universal-single-thread';
import { read, SSF, type CellObject } from 'xlsx';

export const fileProblems = {
  FILE_LOCKED: 'The file has a password',
  FILE_TOO_LONG: 'The file has too many lines',
  FILE_NOT_READ: 'The file is not a CSV or Excel file with a table in it',
} as const;

/** A file that cannot be imported. The message never quotes the file. */
export class FileProblem extends Error {
  constructor(readonly code: keyof typeof fileProblems) {
    super(fileProblems[code]);
  }
}

/** Columns past this are ignored in text and refused in Excel files. */
const MAX_COLUMNS = 200;
/** What an Excel file, which is a zip, may unpack to. */
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, start: number[]) => start.every((b, i) => bytes[i] === b);

/**
 * The lines of a CSV or Excel file, as text. Blank lines are kept, so a
 * line's position is its row number in a spreadsheet. Banks name text files
 * .xls, so the name is not looked at.
 */
export async function readRows(bytes: Uint8Array): Promise<string[][]> {
  let rows: string[][];
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) rows = await readExcel(bytes);
  else if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) rows = readOldExcel(bytes);
  else rows = readText(bytes);
  if (rows.length > MAX_FILE_LINES) throw new FileProblem('FILE_TOO_LONG');
  return rows;
}

function decode(bytes: Uint8Array): string {
  if (startsWith(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function readText(bytes: Uint8Array): string[][] {
  const text = decode(bytes);
  // Web pages, PDFs and other files that are not plain text.
  if (/^\s*<|^%PDF/.test(text) || text.includes('\0')) throw new FileProblem('FILE_NOT_READ');
  return parseSeparated(text, separatorOf(text)).map((row) => row.slice(0, MAX_COLUMNS));
}

/** The separator that splits the most lines into the same number of cells. */
function separatorOf(text: string): string {
  const start = text.slice(0, 50_000);
  let best = { separator: ',', lines: 0, width: 0 };
  for (const separator of [',', '\t', ';', '|']) {
    const widths = new Map<number, number>();
    for (const { length } of parseSeparated(start, separator)) {
      if (length > 1) widths.set(length, (widths.get(length) ?? 0) + 1);
    }
    for (const [width, lines] of widths) {
      if (lines > best.lines || (lines === best.lines && width > best.width)) {
        best = { separator, lines, width };
      }
    }
  }
  return best.separator;
}

/** CSV with any one-character separator. A quote only counts at the start of a cell. */
export function parseSeparated(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at < text.length) {
    let cell = '';
    if (text[at] === '"') {
      at++;
      for (;;) {
        const quote = text.indexOf('"', at);
        const end = quote === -1 ? text.length : quote;
        cell += text.slice(at, end);
        at = end + 1;
        if (text[at] !== '"' || quote === -1) break;
        cell += '"';
        at++;
      }
    }
    const from = at;
    while (at < text.length && text[at] !== separator && text[at] !== '\n' && text[at] !== '\r') {
      at++;
    }
    row.push((cell + text.slice(from, at)).trim());
    if (text[at] === separator) {
      at++;
      if (at < text.length) continue;
      row.push('');
    } else if (text[at] === '\r' && text[at + 1] === '\n') at += 2;
    else at++;
    rows.push(row);
    row = [];
    if (rows.length > MAX_FILE_LINES) break;
  }
  return rows;
}

async function readExcel(bytes: Uint8Array): Promise<string[][]> {
  refuseHuge(bytes);
  let sheets;
  try {
    // Numbers stay as written in the file. As JavaScript numbers they could change.
    sheets = await readXlsx(bytes, { parseNumber: (text) => ({ text }) });
  } catch (err) {
    if (err instanceof InvalidInputError || err instanceof InvalidSpreadsheetError) {
      throw new FileProblem('FILE_NOT_READ');
    }
    throw err;
  }
  return fullest(
    sheets.map(({ data }) =>
      data.map((row) =>
        row.map((cell) => {
          if (cell === null) return '';
          if (cell instanceof Date) {
            return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
          }
          return typeof cell === 'object' ? plainNumber(cell.text) : String(cell).trim();
        }),
      ),
    ),
  );
}

/** The part of SheetJS that knows date formats. It comes without types. */
const dates = SSF as {
  is_date: (format: string) => boolean;
  parse_date_code: (
    value: number,
    options: { date1904: boolean },
  ) => { y: number; m: number; d: number } | null;
};

/** .xls. It is not compressed and has 65,536 rows of 256 columns at most, so it stays small. */
function readOldExcel(bytes: Uint8Array): string[][] {
  // A new Excel file with a password is wrapped in the old container.
  if (Buffer.from(bytes).includes(Buffer.from('EncryptedPackage', 'utf16le'))) {
    throw new FileProblem('FILE_LOCKED');
  }
  let book;
  try {
    book = read(bytes, { type: 'array', dense: true, cellNF: true, cellFormula: false });
  } catch (err) {
    const locked = err instanceof Error && /password/i.test(err.message);
    throw new FileProblem(locked ? 'FILE_LOCKED' : 'FILE_NOT_READ');
  }
  const date1904 = book.Workbook?.WBProps?.date1904 === true;
  const text = (cell: CellObject | undefined): string => {
    if (cell?.v === undefined || cell.t === 'e') return '';
    if (typeof cell.v !== 'number') return String(cell.v).trim();
    if (!dates.is_date(String(cell.z ?? ''))) return plainNumber(String(cell.v));
    const day = dates.parse_date_code(cell.v, { date1904 });
    if (!day) return '';
    return [day.y, day.m, day.d].map((n) => String(n).padStart(2, '0')).join('-');
  };
  return fullest(
    Object.values(book.Sheets).map((sheet) => {
      // Both levels have holes where the sheet is empty.
      const rows = (sheet['!data'] ?? []) as ((CellObject | undefined)[] | undefined)[];
      return Array.from(rows, (row) => Array.from(row ?? [], text));
    }),
  );
}

/** The sheet with the most lines that have something in them. */
function fullest(sheets: string[][][]): string[][] {
  const filled = (rows: string[][]) => rows.filter((row) => row.some(Boolean)).length;
  return sheets.sort((a, b) => filled(b) - filled(a))[0] ?? [];
}

/** Excel writes 20.3 as 20.300000000000001, and large or small numbers as 1.5E7. */
function plainNumber(text: string): string {
  const number = Number(text);
  if (!Number.isFinite(number)) return text;
  const rounded = String(Number(number.toPrecision(15)));
  return rounded.includes('e') ? text : rounded;
}

/**
 * A small Excel file can unpack to gigabytes, and a single cell in the last
 * row and column makes the reader fill in every one before it. Either would
 * take the API down, so both are looked for first.
 */
function refuseHuge(bytes: Uint8Array): void {
  let unpacked = 0;
  let files;
  try {
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!/\.(xml|rels)$/i.test(name)) return false;
        unpacked += originalSize;
        if (unpacked > MAX_UNPACKED_BYTES) throw new FileProblem('FILE_TOO_LONG');
        return true;
      },
    });
  } catch (err) {
    throw err instanceof FileProblem ? err : new FileProblem('FILE_NOT_READ');
  }
  // Only sheets: the themes Excel adds have an "r" that means something else.
  const sheets = Object.values(files)
    .map(decode)
    .filter((xml) => xml.includes('sheetData'));
  for (const sheet of sheets) {
    // "B12" on cells and "12" on rows.
    for (const [, value = ''] of sheet.matchAll(/\sr\s*=\s*["']([^"']*)["']/g)) {
      const [, letters = '', row = '0'] = /^([A-Z]*)(\d*)$/i.exec(value) ?? [];
      const column = Array.from(letters.toUpperCase()).reduce(
        (n, c) => n * 26 + c.charCodeAt(0) - 64,
        0,
      );
      if (Number(row) > MAX_FILE_LINES || column > MAX_COLUMNS || value.includes('&')) {
        throw new FileProblem('FILE_TOO_LONG');
      }
    }
  }
}
