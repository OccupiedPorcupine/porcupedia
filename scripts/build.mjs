// `astro build`, then each scripts/post/*.mjs in name order.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { bin, node, root } from './run.mjs';

node([bin.astro, 'build']);

const post = path.join(root, 'scripts', 'post');
if (existsSync(post)) {
  for (const name of readdirSync(post).filter((n) => n.endsWith('.mjs')).sort()) {
    console.log(`post-build: ${name}`);
    node([path.join(post, name)]);
  }
}
