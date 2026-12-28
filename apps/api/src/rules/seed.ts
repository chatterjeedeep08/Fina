import { createDb, schema } from '@fina/db';
import { jurisdictions } from '@fina/jurisdictions';

const { ruleParams } = schema;

/** Makes rule_params match @fina/jurisdictions. Must connect as fina_owner. */
export async function seedRules(ownerUrl: string): Promise<void> {
  const { db, close } = createDb(ownerUrl, { max: 1 });
  try {
    await db.transaction(async (tx) => {
      await tx.delete(ruleParams);
      await tx
        .insert(ruleParams)
        .values(
          jurisdictions.flatMap(({ countryCode, rules }) =>
            rules.map((rule) => ({ countryCode, ...rule })),
          ),
        );
    });
  } finally {
    await close();
  }
}
