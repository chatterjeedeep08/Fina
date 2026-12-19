import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

export type ReadinessCheck = () => Promise<void>;

export const healthResponse = z
  .object({
    status: z.enum(['ok', 'unavailable']),
    version: z.string(),
    commit: z.string(),
  })
  .meta({ id: 'Health' });

interface Options {
  version: string;
  commit: string;
  checkDatabase: ReadinessCheck;
}

export const healthRoutes: FastifyPluginAsync<Options> = (fastify, opts) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const body = (status: 'ok' | 'unavailable') => ({
    status,
    version: opts.version,
    commit: opts.commit,
  });

  app.get(
    '/health',
    {
      schema: {
        operationId: 'getHealth',
        summary: 'The process is up',
        tags: ['health'],
        response: { 200: healthResponse },
      },
    },
    () => body('ok'),
  );

  app.get(
    '/health/ready',
    {
      schema: {
        operationId: 'getReadiness',
        summary: 'The database is reachable',
        tags: ['health'],
        response: { 200: healthResponse, 503: healthResponse },
      },
    },
    async (req, reply) => {
      try {
        await opts.checkDatabase();
        return body('ok');
      } catch (err) {
        req.log.error({ err }, 'readiness check failed');
        return reply.code(503).send(body('unavailable'));
      }
    },
  );
  return Promise.resolve();
};
