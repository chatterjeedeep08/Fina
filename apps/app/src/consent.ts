import type { ConsentDecisions, ConsentItem, Consents } from '@fina/api-client';
import type { SessionView } from './session';

export type AppView = 'loading' | 'unreachable' | 'signedOut' | 'consent' | 'app';

/** Nobody gets past the consent screen until every required item is agreed to. */
export function appView(
  session: SessionView,
  consents: { data: Consents | undefined; isError: boolean; isFetching: boolean },
): AppView {
  if (session !== 'signedIn') return session;
  if (consents.data) return consents.data.complete ? 'app' : 'consent';
  return consents.isError && !consents.isFetching ? 'unreachable' : 'loading';
}

/** What to ask: anything required and not agreed to, and any choice not yet made. */
export function itemsToAsk({ items }: Consents): ConsentItem[] {
  return items.filter((i) => (i.required ? !i.granted : i.decidedAt === null));
}

/**
 * Ticks are kept by version rather than by purpose, so if a text changes while
 * it is on screen its tick is gone.
 */
export type Ticked = ReadonlySet<string>;

export function missingItems(items: ConsentItem[], ticked: Ticked): ConsentItem[] {
  return items.filter((i) => i.required && !ticked.has(i.version));
}

export function signupDecisions(items: ConsentItem[], ticked: Ticked): ConsentDecisions {
  return {
    source: 'signup',
    decisions: items.map(({ purpose, version }) => ({
      purpose,
      version,
      granted: ticked.has(version),
    })),
  };
}

export function consentErrorText(error: Error): string {
  const { code } = (error.cause ?? {}) as { code?: string };
  if (code === 'TEXT_CHANGED') return 'The text has just been updated. Please read it again.';
  return 'Could not save your choices. Check your connection and try again.';
}

export type LegalBlock = { kind: 'heading' | 'bullet' | 'paragraph'; text: string };

/** Splits a legal text into blocks. The texts use `## ` headings and `- ` lists only. */
export function legalBlocks(body: string): LegalBlock[] {
  return body
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      if (line.startsWith('## ')) return { kind: 'heading', text: line.slice(3) };
      if (line.startsWith('- ')) return { kind: 'bullet', text: line.slice(2) };
      return { kind: 'paragraph', text: line };
    });
}
