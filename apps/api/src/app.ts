import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { randomUUID } from 'node:crypto';
import type { AuthOptions } from './auth/auth';
import { registerAuth } from './auth/plugin';
import { loggerOptions } from './logger';
import { accountRoutes } from './routes/accounts';
import { consentRoutes } from './routes/consents';
import { healthRoutes, type ReadinessCheck } from './routes/health';
import { importRoutes } from './routes/imports';
import { meRoutes } from './routes/me';
import { profileRoutes } from './routes/profile';
import { transactionRoutes } from './routes/transactions';

export interface AppOptions {
  version: string;
  commit: string;
  /** Resolves when the database is reachable as fina_app; rejects otherwise. */
  checkDatabase: ReadinessCheck;
  /** Sign-in and every signed-in route. Without it the app only serves health checks. */
  auth?: AuthOptions;
  logLevel?: string;
  /** Browser origins allowed by CORS. Staging and production serve the web app same-origin. */
  corsOrigins?: string[];
  /** Where logs go; stdout when omitted. For tests. */
  logStream?: NodeJS.WritableStream;
}

export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const logging = loggerOptions(opts.logLevel ?? 'info');
  const app = Fastify({
    logger: {
      ...logging,
      serializers: {
        ...logging.serializers,
        // Path only: query strings can carry user data, and client IPs are
        // personal data we have no use for in logs.
        req: (req: { method: string; url: string }) => ({
          method: req.method,
          path: req.url.split('?')[0],
        }),
      },
      ...(opts.logStream && { stream: opts.logStream }),
    },
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      return typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming)
        ? incoming
        : randomUUID();
    },
    requestIdHeader: false,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.addHook('onSend', async (req, reply) => {
    void reply.header('x-request-id', req.id);
  });

  if (opts.corsOrigins?.length) {
    await app.register(cors, {
      origin: opts.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      // The web app's session is a cookie.
      credentials: true,
    });
  }

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: { title: 'Fina API', version: opts.version },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(healthRoutes, {
    version: opts.version,
    commit: opts.commit,
    checkDatabase: opts.checkDatabase,
  });

  if (opts.auth) {
    registerAuth(app, opts.auth);
    await app.register(meRoutes);
    await app.register(consentRoutes);
    await app.register(profileRoutes);
    await app.register(accountRoutes);
    await app.register(transactionRoutes);
    await app.register(importRoutes);
  }

  app.get('/openapi.json', { schema: { hide: true } }, () => app.swagger());

  return app;
}
