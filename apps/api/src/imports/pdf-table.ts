import { headingsFit, parseDate } from './statement';

/** A piece of text on a page. Distances are in points, from the left and the top. */
export interface PdfText {
  text: string;
  x: number;
  width: number;
  /** The line the letters stand on. */
  y: number;
  height: number;
}

interface Piece {
  text: string;
  from: number;
  to: number;
}
interface Line {
  y: number;
  height: number;
  pieces: Piece[];
}
interface Span {
  from: number;
  to: number;
}

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
/** A line that starts with a date, maybe after a serial number. The year may be on the next line. */
const DATED = new RegExp(
  `^(?:\\d{1,5}\\s+)?(?:\\d{1,2}[-/.]\\d{1,2}[-/.](?:\\d{2,4})?|\\d{4}[-/]\\d{2}[-/]\\d{2}|\\d{1,2}[-/. ]?${MONTH}\\b|${MONTH} \\d{1,2},? \\d{4})`,
  'i',
);
const MONEY = /^[-+(]?(?:₹|rs\.?|inr)?\s*[-+]?\d[\d,]*\.\d{2}\)?-?\s*\(?(?:cr|dr)?\.?\)?$/i;
const FOOTER = /^page\b|\bpage\s*:?\s*\d+|computer.generated|^continued/i;

const textOf = (line: Line) => line.pieces.map((p) => p.text).join(' ');
const isDated = (line: Line) => DATED.test(textOf(line));
const hasMoney = (line: Line) => line.pieces.some((p) => MONEY.test(p.text));

/** The lines of a page, top to bottom. */
function linesOf(page: PdfText[]): Line[] {
  const lines: Line[] = [];
  for (const { text, x, width, y, height } of [...page].sort((a, b) => a.y - b.y)) {
    // Rules drawn with dashes.
    if (/^[-=_*\s]{4,}$/.test(text)) continue;
    let line = lines.at(-1);
    if (!line || y - line.y > 0.4 * Math.max(height, line.height)) {
      line = { y, height, pieces: [] };
      lines.push(line);
    }
    line.height = Math.max(line.height, height);
    // Some statements are typewriter text: a whole line, columns set by spaces.
    const letter = width / text.length;
    for (const match of text.matchAll(/\S+(?: \S+)*/g)) {
      const from = x + match.index * letter;
      line.pieces.push({ text: match[0], from, to: from + match[0].length * letter });
    }
  }
  for (const line of lines) {
    line.pieces.sort((a, b) => a.from - b.from);
    line.pieces = joinCloser(line, 0.1);
  }
  return lines.filter((line) => line.pieces.length > 0);
}

/** Joins pieces less than this share of a letter's height apart. Words are 0.2 to 0.4 apart. */
function joinCloser(line: Line, share: number): Piece[] {
  const joined: Piece[] = [];
  for (const piece of line.pieces) {
    const last = joined.at(-1);
    const gap = last ? piece.from - last.to : Infinity;
    if (last && gap < share * line.height) {
      last.text += (gap > 0.1 * line.height ? ' ' : '') + piece.text;
      last.to = Math.max(last.to, piece.to);
    } else joined.push({ ...piece });
  }
  return joined;
}

const overlap = (a: Span, b: Span) => Math.min(a.to, b.to) - Math.max(a.from, b.from);

/** Headings on up to three lines, "Withdrawal" above "Amt.", put together by column. */
function stack(lines: Line[]): Piece[] {
  const cells: Piece[] = [];
  for (const cell of lines.flatMap((line) => joinCloser(line, 0.6))) {
    const above = cells.find((c) => overlap(c, cell) > 0);
    if (above) {
      above.text += ` ${cell.text}`;
      above.from = Math.min(above.from, cell.from);
      above.to = Math.max(above.to, cell.to);
    } else cells.push({ ...cell });
  }
  return cells.sort((a, b) => a.from - b.from);
}

const MAX_HEADING_LINES = 3;

/** The table's headings, and the line after them. */
function findHeadings(lines: Line[]): { cells: Piece[]; next: number } | null {
  const close = (above: Line, line: Line) => line.y - above.y <= 1.6 * line.height;
  // As few lines as will do, so an address above does not become part of them.
  for (let count = 1; count <= MAX_HEADING_LINES; count++) {
    for (let start = 0; start + count <= lines.length; start++) {
      const band = lines.slice(start, start + count);
      if (band.some((l) => isDated(l) || hasMoney(l))) continue;
      if (band.some((l, i) => i > 0 && !close(band[i - 1] ?? l, l))) continue;
      let cells = stack(band);
      if (cells.length < 3 || !headingsFit(cells.map((c) => c.text))) continue;
      // The headings may go on below: "Amount" above "(INR)".
      let next = start + count;
      for (; next < start + MAX_HEADING_LINES; next++) {
        const [above, line] = [lines[next - 1], lines[next]];
        if (!above || !line || isDated(line) || hasMoney(line)) break;
        if (!close(above, line)) break;
        const more = stack(lines.slice(start, next + 1));
        // A line that would join two columns, or start one, is not a heading.
        if (more.length !== cells.length) break;
        cells = more;
      }
      return { cells, next };
    }
  }
  return null;
}

/**
 * Where the columns are. Text in one column never reaches into the next, so
 * the strips of page that no transaction crosses are what separates them.
 */
function findColumns(headings: Piece[], rows: Line[]): Span[] {
  // Without headings to go by, a gap has to be wider than one between words.
  const least = headings.length > 0 ? 0.5 : 0.6 * Math.max(...rows.map((r) => r.height));
  const spans: Span[] = [];
  const all = [...headings, ...rows.flatMap((r) => r.pieces)].sort((a, b) => a.from - b.from);
  for (const { from, to } of all) {
    const last = spans.at(-1);
    if (last && from - last.to < least) last.to = Math.max(last.to, to);
    else spans.push({ from, to });
  }
  if (headings.length === 0) return spans;

  const inside = (span: Span) => headings.filter((h) => overlap(h, span) > 0);
  // A strip with no heading is part of the column it is closest to, like
  // the "Cr" after an amount, or words that happen to line up.
  for (let i = spans.findIndex((s) => inside(s).length === 0); i !== -1;) {
    const [before, span, after] = [spans[i - 1], spans[i], spans[i + 1]];
    if (!span || (!before && !after)) break;
    const left = before ? span.from - before.to : Infinity;
    const right = after ? after.from - span.to : Infinity;
    const at = left <= right ? i - 1 : i;
    const [a, b] = [spans[at], spans[at + 1]];
    if (a && b) spans.splice(at, 2, { from: a.from, to: b.to });
    i = spans.findIndex((s) => inside(s).length === 0);
  }
  // Columns that touch are parted halfway between their headings.
  return spans.flatMap((span) => {
    const within = inside(span);
    return within.map((h, i) => {
      const [before, after] = [within[i - 1], within[i + 1]];
      return {
        from: before ? (before.to + h.from) / 2 : span.from,
        to: after ? (h.to + after.from) / 2 : span.to,
      };
    });
  });
}

/** The text of each column, line by line. */
const cellLines = (row: Line[], columns: Span[]): string[][] =>
  columns.map((_, i) =>
    row
      .map((line) =>
        line.pieces
          .filter((piece) => columnOf(piece, columns) === i)
          .map((piece) => piece.text)
          .join(' '),
      )
      .filter((text) => text !== ''),
  );

/** Adds a line to those above it, with a space unless a long number was cut in two. */
const addLine = (above: string, line: string) =>
  above + (above === '' || (/\d$/.test(above) && /^\d/.test(line)) ? '' : ' ') + line;

/**
 * Puts lines back together when the bank cut the text every `length` letters,
 * in the middle of words, and then wrapped each part at its spaces.
 */
function joinParts(lines: string[], length: number): string[] {
  const parts: string[] = [];
  let part = '';
  for (const line of lines) {
    if (part !== '' && part.length < length) part += ' ';
    if (part.length >= length) {
      parts.push(part);
      part = '';
    }
    part += line;
  }
  return [...parts, part];
}

/** How many letters a bank cuts a column's text into, or null when it wraps at words. */
function cutLength(cells: string[][]): number | null {
  const length = Math.max(0, ...cells.flat().map((line) => line.length));
  // The same payment every month says nothing new.
  const different = new Map(cells.map((lines) => [lines.join(' '), lines]));
  const long = [...different].flatMap(([text, lines]) => (text.length > length ? [lines] : []));
  // Lines wrapped at words end anywhere, so they do not all add up to one length.
  const exact = long.filter((lines) =>
    joinParts(lines, length)
      .slice(0, -1)
      .every((part) => part.length === length),
  );
  return long.length >= 3 && exact.length >= 0.9 * long.length ? length : null;
}

function toCells(rows: Line[][], columns: Span[]): string[][] {
  const cells = rows.map((row) => cellLines(row, columns));
  const lengths = columns.map((_, i) => cutLength(cells.map((row) => row[i] ?? [])));
  return cells.map((row) =>
    row.map((lines, i) => {
      const length = lengths[i];
      return length ? joinParts(lines, length).join('') : lines.reduce(addLine, '');
    }),
  );
}

function columnOf(piece: Piece, columns: Span[]): number {
  const middle = (piece.from + piece.to) / 2;
  const away = columns.map((c) => Math.max(c.from - middle, middle - c.to, 0));
  return away.indexOf(Math.min(...away));
}

/** How far apart the lines of one row can be, in heights of a letter. */
const MAX_SPACING = 2.5;

/** Whether a line can be more of the row next to it: no amounts, and it keeps to the columns. */
const isMore = (line: Line, columns: Span[]) =>
  !hasMoney(line) &&
  !FOOTER.test(textOf(line)) &&
  line.pieces.every((piece) => {
    const i = columnOf(piece, columns);
    const [column, next] = [columns[i], columns[i + 1]];
    return column && piece.from > column.from - 3 && piece.to < (next?.from ?? column.to + 3);
  });

/**
 * One row for each line with a date, with the lines around it that belong to
 * it: long descriptions wrap, and some banks centre the date beside them.
 */
function rowsOf(lines: Line[], columns: Span[]): Line[][] {
  const gap = (i: number) => (lines[i]?.y ?? 0) - (lines[i - 1]?.y ?? 0);
  const blocksAt = (most: number) => {
    const blocks: Line[][] = [];
    lines.forEach((line, i) => {
      if (i > 0 && gap(i) <= most) blocks.at(-1)?.push(line);
      else blocks.push([line]);
    });
    return blocks;
  };
  // The widest spacing at which no two dates fall together, if rows are
  // spaced out more than the lines in them.
  const spacings = [...new Set(lines.map((_, i) => gap(i)))]
    .filter((g, i) => i > 0 && g <= 2 * (lines[0]?.height ?? 0))
    .sort((a, b) => b - a);
  const spaced = spacings
    .map((most) => blocksAt(most + 0.1))
    .find((blocks) => blocks.every((b) => b.filter(isDated).length <= 1));

  const rows: { y: number; lines: Line[] }[] = [];
  if (spaced && spaced.some((b) => b.length > 1 && b.some(isDated))) {
    for (const block of spaced) {
      const dated = block.find(isDated);
      for (const line of block) {
        if (line !== dated && hasMoney(line)) rows.push({ y: line.y, lines: [line] });
      }
      if (dated) {
        rows.push({ y: dated.y, lines: block.filter((l) => l === dated || isMore(l, columns)) });
      }
    }
  } else {
    let open = false;
    lines.forEach((line, i) => {
      const last = rows.at(-1);
      if (isDated(line) || hasMoney(line)) {
        rows.push({ y: line.y, lines: [line] });
        open = isDated(line);
      } else if (open && last && gap(i) <= MAX_SPACING * line.height && isMore(line, columns)) {
        last.lines.push(line);
      } else open = false;
    });
  }
  return rows.sort((a, b) => a.y - b.y).map((row) => row.lines);
}

/** The rows of every page. One cut by the end of a page goes on at the top of the next table. */
function joinPages(pages: Line[][], columns: Span[]): Line[][] {
  // Without headings on every page, the table starts at the same height on most of them.
  const tops = pages.slice(1).flatMap((lines) => lines.find(isDated)?.y ?? []);
  const all: Line[][] = [];
  for (const [i, lines] of pages.entries()) {
    const rows = rowsOf(lines, columns);
    const last = all.at(-1);
    if (i > 0 && last?.some(isDated)) {
      const start =
        findHeadings(lines)?.next ??
        lines.findIndex((line) => tops.some((top) => Math.abs(top - line.y) < 1));
      const first = start === -1 ? [] : lines.slice(start);
      const end = first.findIndex((line, n) => {
        const above = first[n - 1];
        const far = above && line.y - above.y > MAX_SPACING * line.height;
        return far || isDated(line) || !isMore(line, columns);
      });
      const more = end === -1 ? first : first.slice(0, end);
      // Beside a centred date, they are the start of this page's first row.
      if (!more.some((line) => rows.some((row) => row.includes(line)))) last.push(...more);
    }
    all.push(...rows);
  }
  return all;
}

/**
 * The table of transactions in a PDF: its headings, then a row for each
 * transaction. A PDF has no table in it, only text at places on a page, so
 * the columns and rows are worked out from where things are. Empty when
 * there is nothing like a table.
 */
export function readTable(pages: PdfText[][]): string[][] {
  const all = pages.map(linesOf);
  let headings: Piece[] = [];
  let body = all;
  for (const [i, lines] of all.entries()) {
    const found = findHeadings(lines);
    if (!found) continue;
    headings = found.cells;
    body = [lines.slice(found.next), ...all.slice(i + 1)];
    break;
  }
  const sure = body.flat().filter((line) => isDated(line) && hasMoney(line));
  if (sure.length === 0) return [];
  const columns = findColumns(headings, sure);
  const rows = toCells(joinPages(body, columns), columns);
  const dated = rows.some((row) => row.some((cell) => parseDate(cell, 'dayFirst') !== null));
  const names = columns.map((c) => headings.find((h) => overlap(h, c) > 0)?.text ?? '');
  return dated || headings.length > 0 ? [names, ...rows] : [];
}
