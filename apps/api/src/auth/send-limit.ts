import { lt, schema, sql, type Database } from '@fina/db';

export const MAX_SENDS = 3;
export const WINDOW_MINUTES = 15;

const { codeSendLimits } = schema;
const windowLength = sql.raw(`interval '${String(WINDOW_MINUTES)} minutes'`);
const expired = sql`${codeSendLimits.windowStart} <= now() - ${windowLength}`;

export interface SendTicket {
  allowed: boolean;
  /** Seconds until the next send is possible. Unset while some are left. */
  wait?: number;
}

/**
 * Counts one send for this address, and refuses it when the address already
 * had its three this window. The count and the check are one statement, so
 * parallel requests cannot slip by.
 */
export async function takeSend(authDb: Database, emailHash: string): Promise<SendTicket> {
  await authDb
    .delete(codeSendLimits)
    .where(lt(codeSendLimits.windowStart, sql`now() - interval '1 day'`));

  const [row] = await authDb
    .insert(codeSendLimits)
    .values({ emailHash, sends: 1 })
    .onConflictDoUpdate({
      target: codeSendLimits.emailHash,
      set: {
        sends: sql`case when ${expired} then 1 else ${codeSendLimits.sends} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${codeSendLimits.windowStart} end`,
      },
      setWhere: sql`${expired} or ${codeSendLimits.sends} < ${MAX_SENDS}`,
    })
    .returning({ sends: codeSendLimits.sends });
  if (row && row.sends < MAX_SENDS) return { allowed: true };

  const { rows } = await authDb.execute<{ wait: number }>(sql`
    select ceil(extract(epoch from ${codeSendLimits.windowStart} + ${windowLength} - now()))::int as wait
    from ${codeSendLimits} where ${codeSendLimits.emailHash} = ${emailHash}`);
  return { allowed: row !== undefined, wait: Math.max(1, rows[0]?.wait ?? 1) };
}
