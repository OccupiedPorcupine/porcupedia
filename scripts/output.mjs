// Where the build being made goes: dist/, or what WIKI_OUT names.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { root } from './run.mjs';

export const out = path.resolve(root, process.env.WIKI_OUT || 'dist');

export const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
