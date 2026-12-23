// Builds another content folder, then the sample set, and checks that nothing
// of the first is left behind.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { node, root, sample } from '../scripts/run.mjs';

const other = 'content-switch-check';
const project = path.join(root, other, 'projects', 'only-in-the-other-set');
const items = path.join(root, other, 'items', 'placeholder');
const built = path.join(root, 'dist', 'wiki', 'only-in-the-other-set');

try {
  mkdirSync(project, { recursive: true });
  mkdirSync(items, { recursive: true });
  writeFileSync(
    path.join(project, 'index.md'),
    '---\ntitle: Other set\nsummary: Temporary.\nkind: tool\nstatus: active\nvisibility: local\ncategories: [temporary]\n---\n',
  );
  writeFileSync(path.join(items, 'index.md'), '---\ntitle: Placeholder\nsummary: Temporary.\nkind: concept\n---\n');

  node(['scripts/build.mjs'], { WIKI_CONTENT: `./${other}` });
  assert.ok(existsSync(built), 'the other content set was not built');
  node(['scripts/build.mjs'], sample);
  assert.ok(!existsSync(built), 'a page from the previous content folder is still built');
  console.log('content switch: no stale pages');
} finally {
  rmSync(path.join(root, other), { recursive: true, force: true });
}
