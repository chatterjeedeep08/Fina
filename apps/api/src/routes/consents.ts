import { desc, schema, type Tx } from '@fina/db';
import { consentPurposes, india, isRequired, type ConsentPurpose } from '@fina/jurisdictions';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponse } from '../auth/plugin';

const { consents } = schema;

// The only country so far. Onboarding asks for the country after this screen,
// so a second one needs a way to pick the texts before that.
const { legal, grievance } = india;

const purpose = z.enum(consentPurposes);

const consentsResponse = z.object({
  /** False while any required item is not agreed to in its current wording. */
  complete: z.boolean(),
  items: z.array(
    z.object({
      purpose,
      required: z.boolean(),
      version: z.string(),
      title: z.string(),
      summary: z.string(),
      statement: z.string(),
      body: z.string(),
      /** Whether the person agrees to this version. An older yes does not count. */
      granted: z.boolean(),
      /** When they last decided about this version; null if they never did. */
      decidedAt: z.iso.datetime().nullable(),
    }),
  ),
  grievance: z.object({ name: z.string(), email: z.string(), responseDays: z.number().int() }),
});

const decisionsBody = z.object({
  source: z.enum(['signup', 'settings']),
  decisions: z
    .array(z.object({ purpose, version: z.string().max(100), granted: z.boolean() }))
    .min(1)
    .refine((all) => new Set(all.map((d) => d.purpose)).size === all.length, {
      error: 'one decision per purpose',
    }),
});

async function currentConsents(tx: Tx): Promise<z.infer<typeof consentsResponse>> {
  const latest = await tx
    .selectDistinctOn([consents.purpose])
    .from(consents)
    .orderBy(consents.purpose, desc(consents.id));

  const items = consentPurposes.map((purpose) => {
    const text = legal[purpose];
    const row = latest.find((r) => r.purpose === purpose && r.version === text.version);
    return {
      purpose,
      required: isRequired(purpose),
      ...text,
      granted: row?.granted ?? false,
      decidedAt: row?.decidedAt.toISOString() ?? null,
    };
  });
  return { complete: items.every((i) => i.granted || !i.required), items, grievance };
}

/**
 * preHandler for routes that handle financial data, after app.requireUser:
 * answers 403 until every required item is agreed to in its current wording.
 */
export async function requireConsent(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const { complete } = await req.withUser((tx) => currentConsents(tx));
  if (!complete) {
    await reply
      .code(403)
      .send({ code: 'CONSENT_REQUIRED', message: 'Agree to the required items first' });
  }
}

export const consentRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/consents',
    {
      preHandler: app.requireUser,
      schema: {
        operationId: 'getConsents',
        summary: 'What the signed-in user is asked to agree to, and their answers',
        tags: ['consent'],
        response: { 200: consentsResponse, 401: errorResponse },
      },
    },
    (req) => req.withUser((tx) => currentConsents(tx)),
  );

  app.post(
    '/consents',
    {
      preHandler: app.requireUser,
      schema: {
        operationId: 'recordConsents',
        summary: 'Record consent decisions',
        description:
          'Each decision names the version that was on screen. Required items cannot be refused, ' +
          'and optional ones cannot be recorded before every required one is agreed to.',
        tags: ['consent'],
        body: decisionsBody,
        response: {
          200: consentsResponse,
          400: errorResponse,
          401: errorResponse,
          409: errorResponse,
        },
      },
    },
    async (req, reply) => {
      const { source, decisions } = req.body;
      if (decisions.some((d) => d.version !== legal[d.purpose].version)) {
        return reply
          .code(409)
          .send({ code: 'TEXT_CHANGED', message: 'The text has changed since it was shown' });
      }
      return req.withUser(async (tx, userId) => {
        const before = await currentConsents(tx);
        const decided = new Map<ConsentPurpose, boolean>(
          decisions.map((d) => [d.purpose, d.granted]),
        );
        if (before.items.some((i) => i.required && !(decided.get(i.purpose) ?? i.granted))) {
          return reply
            .code(400)
            .send({ code: 'CONSENT_REQUIRED', message: 'Every required item must be agreed to' });
        }

        // Sending the same answer twice, e.g. on a retry, records it once.
        const changed = before.items.filter((i) => {
          const granted = decided.get(i.purpose);
          return granted !== undefined && (i.decidedAt === null || granted !== i.granted);
        });
        if (changed.length === 0) return before;
        await tx.insert(consents).values(
          changed.map((i) => ({
            userId,
            purpose: i.purpose,
            version: i.version,
            granted: decided.get(i.purpose) ?? false,
            source,
          })),
        );
        return currentConsents(tx);
      });
    },
  );
  return Promise.resolve();
};
