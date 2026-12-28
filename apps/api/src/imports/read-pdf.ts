import process from 'node:process';
import { Worker } from 'node:worker_threads';
import { FileProblem } from './problem';
import { readTable, type PdfText } from './pdf-table';

const MAX_PAGES = 200;
const MAX_TEXTS = 300_000;
const MAX_MS = 20_000;
/** What reading may add to the API's memory. A long statement takes about 100 MB. */
const MAX_MEMORY_MB = 600;
const WATCH_MS = 100;

type Answer = { pages: PdfText[][] } | { problem: 'locked' | 'wrong' | 'long' | 'broken' };

/**
 * Runs in a thread of its own, where it can be stopped: a small PDF can be
 * made to unpack to gigabytes or to take minutes. Kept as text because the
 * bundle, tsx and the tests would each need the path to a file differently.
 */
const reader = `
const { parentPort, workerData } = require('node:worker_threads');
const { url, bytes, password, maxPages, maxTexts } = workerData;
(async () => {
  const { getDocumentProxy } = await import(url);
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes, { password, isEvalSupported: false, verbosity: 0 });
  } catch (err) {
    if (err?.name !== 'PasswordException') return { problem: 'broken' };
    return { problem: password === undefined ? 'locked' : 'wrong' };
  }
  if (pdf.numPages > maxPages) return { problem: 'long' };
  const pages = [];
  let count = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const [a, b, c, d, e, f] = page.getViewport({ scale: 1 }).transform;
    const { items } = await page.getTextContent();
    count += items.length;
    if (count > maxTexts) return { problem: 'long' };
    pages.push(items.flatMap(({ str, transform: t, width }) => {
      if (!str?.trim()) return [];
      const across = a * t[0] + c * t[1];
      const up = b * t[0] + d * t[1];
      // Watermarks and margin notes run at an angle.
      if (across <= 0 || Math.abs(up) > 0.05 * across) return [];
      const height = Math.hypot(a * t[2] + c * t[3], b * t[2] + d * t[3]);
      return [{ text: str, x: a * t[4] + c * t[5] + e, y: b * t[4] + d * t[5] + f, width, height }];
    }));
    page.cleanup();
  }
  return { pages };
})().then((answer) => parentPort.postMessage(answer), () => parentPort.postMessage({ problem: 'broken' }));
`;

function readTexts(
  bytes: Uint8Array,
  password: string | undefined,
  maxMemoryMb: number,
): Promise<Answer> {
  const worker = new Worker(reader, {
    eval: true,
    // Not the API's settings and keys, and nothing written to its log.
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: maxMemoryMb },
    workerData: {
      url: import.meta.resolve('unpdf'),
      bytes: Uint8Array.from(bytes),
      password,
      maxPages: MAX_PAGES,
      maxTexts: MAX_TEXTS,
    },
  });
  let watch: NodeJS.Timeout | undefined;
  return new Promise<Answer>((resolve) => {
    const started = Date.now();
    const before = process.memoryUsage.rss();
    // The thread's own limit does not count the buffers files unpack into.
    watch = setInterval(() => {
      const added = process.memoryUsage.rss() - before;
      if (Date.now() - started > MAX_MS || added > maxMemoryMb * 1024 * 1024) {
        resolve({ problem: 'long' });
      }
    }, WATCH_MS);
    worker.once('message', resolve);
    // Out of memory ends up here.
    worker.once('error', () => {
      resolve({ problem: 'long' });
    });
  }).finally(() => {
    clearInterval(watch);
    return worker.terminate();
  });
}

const codes = {
  locked: 'PDF_LOCKED',
  wrong: 'PDF_WRONG_PASSWORD',
  long: 'FILE_TOO_LONG',
  broken: 'FILE_NOT_READ',
} as const;

/** The transactions table in a PDF statement. The password is used once and not kept. */
export async function readPdf(
  bytes: Uint8Array,
  password?: string,
  maxMemoryMb = MAX_MEMORY_MB,
): Promise<string[][]> {
  const answer = await readTexts(bytes, password, maxMemoryMb);
  if ('problem' in answer) throw new FileProblem(codes[answer.problem]);
  // A scan is a picture of a statement.
  if (answer.pages.every((page) => page.length === 0)) throw new FileProblem('PDF_SCANNED');
  const rows = readTable(answer.pages);
  if (rows.length === 0) throw new FileProblem('FILE_NOT_READ');
  return rows;
}
