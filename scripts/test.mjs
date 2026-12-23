import { readdirSync } from 'node:fs';
import path from 'node:path';
import { node, root, sample } from './run.mjs';

// Relative paths: the test runner reads arguments as globs, and the folder
// above the repository may contain brackets.
const files = readdirSync(path.join(root, 'tests', 'unit'))
  .filter((name) => name.endsWith('.test.ts'))
  .map((name) => `tests/unit/${name}`);

node(['--test', ...files], sample);
