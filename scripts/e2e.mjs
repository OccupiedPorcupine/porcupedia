import { bin, node, sample } from './run.mjs';

node(['scripts/build.mjs'], sample);
node([bin.playwright, 'test', ...process.argv.slice(2)], sample);
