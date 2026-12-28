import { createHash } from 'node:crypto';
import type { ConsentText } from './consent';

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;

/** Reads one file from in/legal. Used to generate legal.ts, not at runtime. */
export function parseLegalText(raw: string): ConsentText {
  // The same words must hash the same on Windows and Linux checkouts.
  const source = raw.replaceAll('\r\n', '\n');
  const [, head, body] = FRONT_MATTER.exec(source) ?? [];
  if (head === undefined || body === undefined) throw new Error('missing front matter');

  const fields = new Map(
    head.split('\n').map((line) => {
      const colon = line.indexOf(': ');
      if (colon < 1) throw new Error(`not a "key: value" line: ${line}`);
      return [line.slice(0, colon), line.slice(colon + 2).trim()] as const;
    }),
  );
  const field = (name: string) => {
    const value = fields.get(name);
    if (!value) throw new Error(`missing ${name}`);
    return value;
  };

  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  return {
    version: `${field('label')}+${hash}`,
    title: field('title'),
    summary: field('summary'),
    statement: field('statement'),
    body: body.trim(),
  };
}
