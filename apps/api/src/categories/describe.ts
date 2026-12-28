/** What a statement's description says, as far as it can be told. */
export interface Described {
  upi: boolean;
  /** Who was paid or who paid, in lower case without punctuation. Banks cut long names short. */
  name: string;
  /** The part of a UPI ID before the @, in lower case. */
  handle: string;
  /** Everything, in lower case. */
  all: string;
}

/** Lower case words with nothing between them but single spaces. */
const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/** Without references, card numbers and years: words that have a digit in them. */
const plain = (text: string) =>
  words(text)
    .split(' ')
    .filter((word) => !/\d/.test(word))
    .join(' ');

/** Parts between slashes that are not a name: codes, and what UPI apps write as the note. */
const NOT_A_NAME =
  /^(upi.*|dr|cr|p2[amv]|to transfer.*|by transfer.*|[a-z]{4}|[a-z]{4}0.*|.* bank.*|(pay|paid|payment|sent|collect|request|no remarks|na)\b.*)$/i;

function readUpi(text: string): Pick<Described, 'name' | 'handle'> {
  const at = text.indexOf('@');
  // "UPI-NAME-handle@bank-IFSC-reference-note"
  const dashes = /^(?:rev-)?upi-([^-]*)-?(.*)$/i.exec(text);
  if (dashes && !text.slice(0, at === -1 ? undefined : at).includes('/')) {
    const [, name = '', rest = ''] = dashes;
    const end = rest.indexOf('@');
    return { name: plain(name), handle: end === -1 ? '' : handleOf(rest.slice(0, end)) };
  }
  // "UPI/P2M/reference/NAME/note", "UPIOUT/reference/handle@bank/note"
  const parts = text.split('/').map((part) => part.trim());
  const own = parts.findIndex((part) => part.includes('@'));
  const handle = handleOf((parts[own] ?? '').split('@')[0] ?? '');
  const before = parts.slice(1, own === -1 ? undefined : own);
  return {
    name:
      before
        .filter((p) => !NOT_A_NAME.test(p))
        .map(plain)
        .find(Boolean) ?? '',
    handle,
  };
}

const handleOf = (text: string) => text.replace(/\s/g, '').toLowerCase();

/** The bank's code at the start of a reference that was cut: "CITIN" in "CITIN··1234". */
const CUT_REFERENCE = /[a-z]+··\d+/gi;

const EXCHANGE = /^(bse|nse)$/;
const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/g;

export function describe(text: string): Described {
  const all = text.toLowerCase();
  if (/^(rev-)?upi|\bupi\//i.test(text)) return { upi: true, ...readUpi(text), all };

  // "POS 4805XXXX1234 NAME"
  const pos = /^(?:pos|ecom|pcd|vps|vin|ips)\b[ /-]*(?:[\dx*·]+[ /-]+)?(.+)$/i.exec(text);
  if (pos) return { upi: false, name: plain(pos[1] ?? ''), handle: '', all };

  // "NEFT CR-IFSC-NAME-own name-reference", "NEFT-reference-NAME-note",
  // "IMPS-reference-NAME-...", "ACH D- NAME-reference"
  const moved =
    /^(neft|rtgs|imps|ach|nach|ecs|ft)\b[ -/]*(?:(?:[cd]r?|p2[ap])\b)?[ -/]*(.+)$/i.exec(text);
  if (moved) {
    const named = (moved[2] ?? '')
      .replace(CUT_REFERENCE, ' ')
      .split(/[-/]/)
      .map(plain)
      .find((part) => part.length > 2 && !EXCHANGE.test(part));
    if (named) return { upi: false, name: named, handle: '', all };
  }
  return {
    upi: false,
    name: plain(text).replace(MONTH, '').replace(/\s+/g, ' ').trim(),
    handle: '',
    all,
  };
}

/** Longer than any name a bank gives, short enough to index. */
const MAX_PAYEE = 80;

/**
 * The same for every transaction with the same person or company, so that a
 * correction to one can apply to the others. Null when nothing names them.
 */
export function payeeOf(text: string): string | null {
  const { name, handle } = describe(text);
  // Phones add "-1" to a second bank account's UPI ID.
  if (name === '' && !/[a-z]/.test(handle)) return null;
  return (name || handle.replace(/-\d$/, '')).slice(0, MAX_PAYEE).trim() || null;
}
