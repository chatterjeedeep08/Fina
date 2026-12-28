// Turns in/legal/*.md into src/in/legal.ts, so that the texts can be bundled.
import { writeFile } from 'node:fs/promises';
import { readLegalTexts } from '../src/read-legal';

const texts = await readLegalTexts('in');
await writeFile(
  new URL('../src/in/legal.ts', import.meta.url),
  `// Generated from in/legal/*.md. Edit those, then run
// \`pnpm --filter @fina/jurisdictions generate\`.
import type { ConsentPurpose, ConsentText } from '../consent';

export const legal: Record<ConsentPurpose, ConsentText> = ${JSON.stringify(texts, null, 2)};
`,
);
