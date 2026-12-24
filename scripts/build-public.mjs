// Builds the site that others may see into dist-public/, from a filtered copy of
// the content. dist/ and the full wiki are left alone. `--sample` uses the
// sample pages.
import path from 'node:path';
import { resolveContentDir } from '../src/lib/content-dir.ts';
import { publish } from '../src/lib/publish.ts';
import { node, root } from './run.mjs';

const content = resolveContentDir(root, process.argv.includes('--sample') ? 'sample-content' : undefined);
const copy = 'content-public';
const { included, excluded } = publish(content.dir, path.join(root, copy));
console.log(`Public pages from ${content.relative}:\n${included.map((p) => `  + ${p}`).join('\n')}`);
console.log(`Left out: ${excluded.length}\n${excluded.map((p) => `  - ${p}`).join('\n')}`);
node(['scripts/build.mjs'], { WIKI_CONTENT: `./${copy}`, WIKI_OUT: 'dist-public' });
