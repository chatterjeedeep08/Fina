import type { Health } from '@fina/api-client';

export type HealthState =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ok'; health: Health };

/** The line the Home tab shows, e.g. "API: ok (v0.1.0, abc1234)". */
export function healthLabel(state: HealthState): string {
  switch (state.kind) {
    case 'loading':
      return 'API: checking…';
    case 'error':
      return `API: unreachable (${state.message})`;
    case 'ok':
      return `API: ${state.health.status} (v${state.health.version}, ${state.health.commit.slice(0, 7)})`;
  }
}
