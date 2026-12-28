import { strToU8, zipSync } from 'fflate';

const xml = (body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>${body}`);
const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const rels = 'http://schemas.openxmlformats.org';

/** A real .xlsx around the given <row> elements. Style 1 is a date. */
export const excelFile = (rows: string): Uint8Array =>
  zipSync({
    '[Content_Types].xml': xml(`<Types xmlns="${rels}/package/2006/content-types"/>`),
    'xl/workbook.xml': xml(
      `<workbook ${main} xmlns:r="${rels}/officeDocument/2006/relationships"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': xml(
      `<Relationships xmlns="${rels}/package/2006/relationships"><Relationship Id="rId1" Type="${rels}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rels}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': xml(
      `<styleSheet ${main}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    ),
    // Excel's own themes have attributes like this one.
    'xl/theme/theme1.xml': xml('<fillToRect l="50000" r="50000"/>'),
    'xl/worksheets/sheet1.xml': xml(
      `<worksheet ${main}><sheetData>${rows}</sheetData></worksheet>`,
    ),
  });

export const textCell = (at: string, text: string) =>
  `<c r="${at}" t="inlineStr"><is><t>${text}</t></is></c>`;
export const numberCell = (at: string, value: string, style = 0) =>
  `<c r="${at}" s="${String(style)}"><v>${value}</v></c>`;
