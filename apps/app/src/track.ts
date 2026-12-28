import { createTrack } from './analytics';
import { posthogHost, posthogKey } from './config';

export const track = createTrack({
  key: posthogKey,
  host: posthogHost,
  fetch: (...args) => fetch(...args),
});
