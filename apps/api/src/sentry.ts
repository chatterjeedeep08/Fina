import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';
import type { Config } from './config';

/**
 * Sentry must never receive financial data. This drops everything that can
 * carry user input: request bodies, query strings, cookies, headers other
 * than a few safe ones, breadcrumb data, and extra context.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const out: ErrorEvent = { ...event };
  if (out.request) {
    const { method, url } = out.request;
    out.request = {
      ...(method === undefined ? {} : { method }),
      // Drop the query string; keep the path for grouping.
      ...(url === undefined ? {} : { url: url.split('?')[0] ?? '' }),
    };
  }
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs.map(({ data: _data, message: _message, ...crumb }) => crumb);
  }
  delete out.extra;
  delete out.user;
  if (out.contexts) {
    const { trace, runtime, os, app } = out.contexts;
    out.contexts = {
      ...(trace && { trace }),
      ...(runtime && { runtime }),
      ...(os && { os }),
      ...(app && { app }),
    };
  }
  return out;
}

export function initSentry(config: Config, serverName: string): void {
  if (config.SENTRY_DSN === undefined) return;
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.APP_ENV,
    release: config.GIT_COMMIT,
    serverName,
    // Collect nothing that can hold user input; scrubEvent is the backstop.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: ({ data: _data, ...crumb }) => crumb,
  });
}
