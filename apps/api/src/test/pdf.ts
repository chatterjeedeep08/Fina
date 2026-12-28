type Placed = [x: number, y: number, text: string];

/** Courier, so every letter is this share of the size wide. */
const LETTER = 0.6;
export const SIZE = 8;

/** Where text has to start to end at `x`, as amounts do. */
export const endAt = (x: number, text: string) => x - text.length * LETTER * SIZE;

/** A PDF with text at the given places, from the left and the top of each page. */
export function pdfFile(...pages: Placed[][]): Uint8Array {
  const kids = pages.map((_, i) => `${String(4 + i * 2)} 0 R`).join(' ');
  const objects = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Kids[${kids}]/Count ${String(pages.length)}/MediaBox[0 0 600 800]/Resources<</Font<</F 3 0 R>>>>>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Courier>>',
    ...pages.flatMap((page, i) => {
      const drawn = page.map(
        ([x, y, text]) =>
          `BT /F ${String(SIZE)} Tf ${x.toFixed(2)} ${String(800 - y)} Td (${text.replace(/[()\\]/g, '\\$&')}) Tj ET`,
      );
      const stream = drawn.join('\n');
      return [
        `<</Type/Page/Parent 2 0 R/Contents ${String(5 + i * 2)} 0 R>>`,
        `<</Length ${String(stream.length)}>>stream\n${stream}\nendstream`,
      ];
    }),
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const at = file.length;
    file += `${String(i + 1)} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, '0')} 00000 n \n`;
  });
  const size = String(objects.length + 1);
  file += `xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer<</Size ${size}/Root 1 0 R>>\nstartxref\n${String(file.length)}\n%%EOF`;
  return Buffer.from(file, 'latin1');
}
