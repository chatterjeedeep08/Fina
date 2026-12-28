import { describe, expect, test } from 'vitest';
import { india } from './in';
import { parseLegalText } from './legal-source';
import { readLegalTexts } from './read-legal';

const file = (body: string) =>
  `---\ntitle: T\nlabel: v1\nsummary: Fina: a summary\nstatement: I agree.\n---\n\n${body}\n`;

describe('parseLegalText', () => {
  test('reads the fields and the body', () => {
    expect(parseLegalText(file('Hello.'))).toEqual({
      version: expect.stringMatching(/^v1\+[0-9a-f]{12}$/) as string,
      title: 'T',
      summary: 'Fina: a summary',
      statement: 'I agree.',
      body: 'Hello.',
    });
  });

  test('any change of wording changes the version; line endings do not', () => {
    const { version } = parseLegalText(file('Hello.'));
    expect(parseLegalText(file('Hello!')).version).not.toBe(version);
    expect(parseLegalText(file('Hello.').replaceAll('\n', '\r\n')).version).toBe(version);
  });

  test('refuses a file with a missing field', () => {
    expect(() => parseLegalText('No front matter')).toThrow('front matter');
    expect(() => parseLegalText('---\ntitle: T\n---\n')).toThrow('missing label');
  });
});

describe('India', () => {
  test('legal.ts matches the Markdown (if not, run the generate script)', async () => {
    expect(india.legal).toEqual(await readLegalTexts('in'));
  });

  test('bodies use only what the app can show: headings, lists and paragraphs', () => {
    for (const { body } of Object.values(india.legal)) {
      expect(body).not.toMatch(/[*_`[\]<>|]|^#(?!# )|^\d+\. |^ /m);
    }
  });

  test('complaints are answered within the 90 days the DPDP Rules allow', () => {
    expect(india.grievance.responseDays).toBeLessThanOrEqual(90);
  });
});
