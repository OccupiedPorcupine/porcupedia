// Type check, unit tests, build time, sample build, e2e.
import { bin, node, sample } from './run.mjs';

node([bin.astro, 'check'], sample);
node(['scripts/test.mjs']);
node(['tests/content-switch.mjs']);
node(['tests/build-time.mjs']);
node(['scripts/build.mjs'], sample);
node([bin.playwright, 'test'], sample);
