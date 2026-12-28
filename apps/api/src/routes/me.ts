import { eq, schema } from '@fina/db';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '../auth/plugin';

export const meResponse = z.object({
  id: z.uuid(),
  email: z.string(),
  /** ISO 3166-1 alpha-2; null until onboarding asks for it. */
  countryCode: z.string().nullable(),
});

export const meRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const { users } = schema;

  app.get(
    '/me',
    {
      preHandler: app.requireUser,
      schema: {
        operationId: 'getMe',
        summary: 'The signed-in user',
        tags: ['user'],
        response: { 200: meResponse, 401: errorResponse },
      },
    },
    (req) =>
      req.withUser(async (tx, userId) => {
        const [me] = await tx
          .select({ id: users.id, email: users.email, countryCode: users.countryCode })
          .from(users)
          .where(eq(users.id, userId));
        if (!me) throw new Error('signed-in user has no row in users');
        return me;
      }),
  );
  return Promise.resolve();
};
