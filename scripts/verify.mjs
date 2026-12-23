// Type check, unit tests, sample build, e2e.
import { bin, node, sample } from './run.mjs';

node([bin.astro, 'check'], sample);
node(['scripts/test.mjs']);
node(['tests/content-switch.mjs']);
node(['scripts/build.mjs'], sample);
node([bin.playwright, 'test'], sample);
