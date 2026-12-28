import { runMigrations } from '@fina/db';
import { ownerUrl } from './env';

export default async function setup(): Promise<void> {
  await runMigrations(ownerUrl);
}
