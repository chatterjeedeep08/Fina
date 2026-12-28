import type { SendCodeResult } from '@fina/contracts';
import { withUser, type Tx } from '@fina/db';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { CODE_LENGTH, createAuth, keyedHash, type AuthOptions } from './auth';
import { takeSend } from './send-limit';

declare module 'fastify' {
  interface FastifyInstance {
    /** preHandler for signed-in routes: answers 401, or sets req.withUser. */
    requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    /**
     * Runs database work as the signed-in user, inside withUser(). Only on
     * routes with `preHandler: app.requireUser`.
     *
     * After a change, return the body from `fn` rather than calling
     * reply.send() in it: send() answers at once, before the commit.
     */
    withUser: <T>(fn: (tx: Tx, userId: string) => Promise<T>) => Promise<T>;
  }
}

export const errorResponse = z.object({ code: z.string(), message: z.string() });

const email = z.email().max(254).toLowerCase();
const sendBody = z.object({ email, type: z.literal('sign-in') });
const signInBody = z.object({
  email,
  otp: z.string().regex(new RegExp(`^\\d{${String(CODE_LENGTH)}}$`)),
});

const socialBody = z.object({ provider: z.literal('google') });

/**
 * Mounts sign-in under /auth and adds app.requireUser.
 *
 * Better Auth ships many more endpoints than Fina uses (passwords, email
 * change, account linking). Only the routes listed here exist; the rest are
 * 404 until something needs them.
 */
export function registerAuth(fastify: FastifyInstance, opts: AuthOptions): void {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const auth = createAuth(opts, app.log);
  const hidden = { hide: true } as const;

  /** `extra` is added to the JSON answer when Better Auth accepts the request. */
  async function forward(
    req: FastifyRequest,
    reply: FastifyReply,
    path: string,
    body?: unknown,
    extra?: object,
  ) {
    const headers = fromNodeHeaders(req.headers);
    headers.delete('content-length');
    // Native apps have no Origin header, so @better-auth/expo's client sends
    // its URL scheme in expo-origin. A browser's own Origin always wins. The
    // server half of that package does this too, but it pulls the whole of
    // Expo into this image.
    const expoOrigin = headers.get('expo-origin');
    if (expoOrigin !== null && !headers.has('origin')) headers.set('origin', expoOrigin);
    const res = await auth.handler(
      new Request(`${opts.publicUrl}/auth${path}`, {
        method: req.method,
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    );
    res.headers.forEach((value, name) => {
      if (name !== 'set-cookie' && name !== 'content-length') void reply.header(name, value);
    });
    const cookies = res.headers.getSetCookie();
    if (cookies.length > 0) void reply.header('set-cookie', cookies);
    const text = await res.text();
    const answer =
      extra && res.ok ? JSON.stringify({ ...(JSON.parse(text) as object), ...extra }) : text;
    return reply.code(res.status).send(answer);
  }

  app.post(
    '/auth/email-otp/send-verification-otp',
    { schema: { ...hidden, body: sendBody } },
    async (req, reply) => {
      if (!opts.sendCode) {
        return reply
          .code(503)
          .send({ code: 'EMAIL_UNAVAILABLE', message: 'Sign-in codes cannot be sent right now' });
      }
      const { allowed, wait } = await takeSend(
        opts.authDb,
        keyedHash(opts.secret, 'send-limit', req.body.email),
      );
      if (!allowed) {
        return reply.code(429).header('retry-after', wait).send({
          code: 'TOO_MANY_CODES',
          message: 'Too many codes requested for this address',
          retryAfterSeconds: wait,
        });
      }
      const last: Partial<SendCodeResult> | undefined =
        wait === undefined ? undefined : { nextSendInSeconds: wait };
      return forward(req, reply, '/email-otp/send-verification-otp', req.body, last);
    },
  );

  app.post('/auth/sign-in/email-otp', { schema: { ...hidden, body: signInBody } }, (req, reply) =>
    forward(req, reply, '/sign-in/email-otp', req.body),
  );

  // Answers with Google's address for the browser to open. Where the person
  // lands afterwards is fixed here, never taken from the request.
  app.post(
    '/auth/sign-in/social',
    { schema: { ...hidden, body: socialBody } },
    async (req, reply) => {
      if (!opts.google) {
        return reply
          .code(503)
          .send({ code: 'GOOGLE_UNAVAILABLE', message: 'Google sign-in is not set up' });
      }
      return forward(req, reply, '/sign-in/social', {
        provider: req.body.provider,
        callbackURL: `${opts.webUrl}/`,
        errorCallbackURL: `${opts.webUrl}/sign-in`,
      });
    },
  );

  // Google sends the browser back here with a one-time code.
  app.get('/auth/callback/google', { schema: hidden }, (req, reply) =>
    forward(req, reply, `/callback/google${new URL(req.url, opts.publicUrl).search}`),
  );

  app.get('/auth/get-session', { schema: hidden }, (req, reply) =>
    forward(req, reply, '/get-session'),
  );

  app.post('/auth/sign-out', { schema: hidden }, (req, reply) =>
    forward(req, reply, '/sign-out', {}),
  );

  app.decorateRequest('withUser', () => {
    throw new Error('req.withUser needs preHandler: app.requireUser');
  });

  app.decorate('requireUser', async (req: FastifyRequest, reply: FastifyReply) => {
    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });
    // Set when the session's expiry just moved, so the cookie moves with it.
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) void reply.header('set-cookie', cookies);
    if (!session) {
      return reply.code(401).send({ code: 'UNAUTHENTICATED', message: 'Sign in to continue' });
    }
    const userId = session.user.id;
    req.withUser = (fn) => withUser(opts.db, userId, (tx) => fn(tx, userId));
  });
}
