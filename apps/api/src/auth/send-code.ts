import process from 'node:process';

export interface CodeMessage {
  email: string;
  code: string;
  minutes: number;
}

export type SendCode = (message: CodeMessage) => Promise<void>;

/**
 * Prints the code in the terminal instead of emailing it. Local development
 * only: anywhere else this would put working sign-in codes in the logs.
 */
export const printCode: SendCode = ({ email, code, minutes }) => {
  process.stdout.write(
    `\n  Sign-in code for ${email}: ${code}  (works for ${String(minutes)} minutes)\n\n`,
  );
  return Promise.resolve();
};
