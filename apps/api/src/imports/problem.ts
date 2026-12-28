export const fileProblems = {
  FILE_LOCKED: 'The Excel file has a password',
  FILE_TOO_LONG: 'The file has too many lines',
  FILE_NOT_READ: 'The file is not a statement with a table in it',
  PDF_LOCKED: 'The PDF needs a password',
  PDF_WRONG_PASSWORD: 'The password does not open the PDF',
  PDF_SCANNED: 'The PDF has pictures of pages and no text',
} as const;

/** A file that cannot be imported. The message never quotes the file. */
export class FileProblem extends Error {
  constructor(readonly code: keyof typeof fileProblems) {
    super(fileProblems[code]);
  }
}
