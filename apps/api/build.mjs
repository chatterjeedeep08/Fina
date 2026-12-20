// Bundles the three entrypoints for the container image. Workspace packages
// (@fina/*) are TypeScript source, so they are bundled in, along with their
// own dependencies (drizzle-orm). This package's npm dependencies stay
// external and come from the pruned production install.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const external = Object.keys(pkg.dependencies ?? {}).filter((d) => !d.startsWith('@fina/'));

await build({
  entryPoints: ['src/server.ts', 'src/worker.ts', 'src/migrate.ts', 'src/bootstrap-db.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  external,
  logLevel: 'info',
});
