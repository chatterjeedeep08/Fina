/** Wrong tries a sign-in code allows. The last of them closes the code. */
export const CODE_ATTEMPTS = 5;

/** The API's answer when a sign-in code was sent. */
export interface SendCodeResult {
  success: boolean;
  /** Seconds until this address can be sent another code. Only set once no sends are left. */
  nextSendInSeconds?: number;
}
