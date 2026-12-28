import { onboardingSteps, Profile, StepAnswer } from '@fina/contracts';
import { CURRENCY_CODES, riskAppetite, type CurrencyCode, type Money } from '@fina/domain';
import { eq, schema, sql, type Tx } from '@fina/db';
import { jurisdictions, type Jurisdiction } from '@fina/jurisdictions';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { z } from 'zod';
import { errorResponse } from '../auth/plugin';
import { requireConsent } from './consents';

const { profiles, users } = schema;

type ProfileRow = typeof profiles.$inferSelect;
type ProfileBody = z.infer<typeof Profile>;
type Answer = z.infer<typeof StepAnswer>;

const country = (j: Jurisdiction) => ({
  code: j.countryCode,
  name: j.name,
  currency: j.currency,
  locale: j.locale,
});
const countries = jurisdictions.map(country);

function toCurrency(value: string): CurrencyCode {
  const known = CURRENCY_CODES.find((c) => c === value);
  if (!known) throw new Error('profile has an unknown currency');
  return known;
}

function toAnswers(row: ProfileRow, countryCode: string | null): ProfileBody['answers'] {
  const currency = toCurrency(row.currency);
  const money = (amountMinor: bigint | string): Money => ({
    amountMinor: BigInt(amountMinor),
    currency,
  });
  const costs = row.fixedCostsBreakdown;
  return {
    country: countries.find((c) => c.code === countryCode) ?? null,
    income:
      row.monthlyIncomeMinor === null || !row.incomeFrequency || !row.incomeStability
        ? null
        : {
            monthly: money(row.monthlyIncomeMinor),
            frequency: row.incomeFrequency,
            stability: row.incomeStability,
          },
    household:
      row.dependants === null || row.sharesCosts === null
        ? null
        : { dependants: row.dependants, sharesCosts: row.sharesCosts },
    fixed_costs:
      row.fixedCostsMinor === null || row.hasEmergencyFund === null
        ? null
        : {
            monthly: money(row.fixedCostsMinor),
            breakdown: costs && {
              housing: money(costs.housing),
              utilities: money(costs.utilities),
              school_fees: money(costs.school_fees),
              other: money(costs.other),
            },
            hasEmergencyFund: row.hasEmergencyFund,
          },
    debts: row.debtsSummary && {
      items: row.debtsSummary.map((d) => ({
        type: d.type,
        outstanding: d.outstandingMinor === null ? null : money(d.outstandingMinor),
        annualRate: d.annualRate,
      })),
    },
    risk:
      row.riskAnswers && row.riskAppetite
        ? { answers: row.riskAnswers, appetite: row.riskAppetite }
        : null,
    tax: row.taxRegime && { regime: row.taxRegime },
  };
}

const nothingYet: ProfileBody['answers'] = {
  country: null,
  income: null,
  household: null,
  fixed_costs: null,
  debts: null,
  risk: null,
  tax: null,
};

async function currentProfile(tx: Tx, userId: string): Promise<ProfileBody> {
  const [found] = await tx
    .select({ profile: profiles, countryCode: users.countryCode })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(eq(profiles.userId, userId));
  return {
    step: found?.profile.onboardingStep ?? 'country',
    countries,
    answers: found ? toAnswers(found.profile, found.countryCode) : nothingYet,
  };
}

/** The columns that hold one step's answer. */
function toColumns(body: Exclude<Answer, { step: 'country' }>): Partial<ProfileRow> {
  switch (body.step) {
    case 'income':
      return {
        monthlyIncomeMinor: body.answer.monthly.amountMinor,
        incomeFrequency: body.answer.frequency,
        incomeStability: body.answer.stability,
      };
    case 'household':
      return { dependants: body.answer.dependants, sharesCosts: body.answer.sharesCosts };
    case 'fixed_costs': {
      const { monthly, breakdown, hasEmergencyFund } = body.answer;
      return {
        fixedCostsMinor: monthly.amountMinor,
        fixedCostsBreakdown: breakdown && {
          housing: breakdown.housing.amountMinor.toString(),
          utilities: breakdown.utilities.amountMinor.toString(),
          school_fees: breakdown.school_fees.amountMinor.toString(),
          other: breakdown.other.amountMinor.toString(),
        },
        hasEmergencyFund,
      };
    }
    case 'debts':
      return {
        debtsSummary: body.answer.items.map((d) => ({
          type: d.type,
          outstandingMinor: d.outstanding?.amountMinor.toString() ?? null,
          annualRate: d.annualRate,
        })),
      };
    case 'risk':
      return {
        riskAnswers: body.answer.answers,
        riskAppetite: riskAppetite(body.answer.answers),
      };
    case 'tax':
      return { taxRegime: body.answer.regime };
  }
}

/** Every currency named in an answer. */
function currenciesIn(body: Answer): CurrencyCode[] {
  if (body.step === 'income') return [body.answer.monthly.currency];
  // A breakdown in another currency than its total is refused by the schema.
  if (body.step === 'fixed_costs') return [body.answer.monthly.currency];
  if (body.step === 'debts') {
    return body.answer.items.flatMap((d) => (d.outstanding ? [d.outstanding.currency] : []));
  }
  return [];
}

export const profileRoutes: FastifyPluginAsync = (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/profile',
    {
      preHandler: [app.requireUser, requireConsent],
      schema: {
        operationId: 'getProfile',
        summary: "The signed-in user's financial profile, and the onboarding step they are on",
        tags: ['profile'],
        response: { 200: Profile, 401: errorResponse, 403: errorResponse },
      },
    },
    (req) => req.withUser(currentProfile),
  );

  app.patch(
    '/profile',
    {
      preHandler: [app.requireUser, requireConsent],
      schema: {
        operationId: 'answerProfileStep',
        summary: 'Answer one onboarding step, or change an earlier answer',
        description:
          'Steps are answered in order. Answering the current one moves on to the next; ' +
          'answering an earlier one again changes it and nothing else.',
        tags: ['profile'],
        body: StepAnswer,
        response: {
          200: Profile,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          409: errorResponse,
        },
      },
    },
    (req, reply) =>
      req.withUser(async (tx, userId) => {
        const { body } = req;
        const next = onboardingSteps[onboardingSteps.indexOf(body.step) + 1] ?? 'done';

        if (body.step === 'country') {
          const chosen = countries.find((c) => c.code === body.answer.countryCode);
          if (!chosen) {
            return reply.code(400).send({
              code: 'COUNTRY_UNAVAILABLE',
              message: 'Fina is not available in this country yet',
            });
          }
          await tx
            .update(users)
            .set({ countryCode: chosen.code, updatedAt: sql`now()` })
            .where(eq(users.id, userId));
          // Only one currency exists so far. A second one has to decide here
          // what happens to amounts already given in the first.
          await tx
            .insert(profiles)
            .values({ userId, onboardingStep: next, currency: chosen.currency })
            .onConflictDoUpdate({
              target: profiles.userId,
              set: { currency: chosen.currency, updatedAt: sql`now()` },
            });
          return currentProfile(tx, userId);
        }

        const [row] = await tx
          .select({ step: profiles.onboardingStep, currency: profiles.currency })
          .from(profiles)
          .where(eq(profiles.userId, userId))
          .for('update');
        const reached = row?.step ?? 'country';
        if (
          reached !== 'done' &&
          onboardingSteps.indexOf(body.step) > onboardingSteps.indexOf(reached)
        ) {
          return reply
            .code(409)
            .send({ code: 'STEP_NOT_REACHED', message: 'Answer the earlier steps first' });
        }
        if (currenciesIn(body).some((c) => c !== row?.currency)) {
          return reply
            .code(400)
            .send({ code: 'WRONG_CURRENCY', message: "Amounts must be in the profile's currency" });
        }
        await tx
          .update(profiles)
          .set({
            ...toColumns(body),
            ...(reached === body.step && { onboardingStep: next }),
            updatedAt: sql`now()`,
          })
          .where(eq(profiles.userId, userId));
        return currentProfile(tx, userId);
      }),
  );
  return Promise.resolve();
};
