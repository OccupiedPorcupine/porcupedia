// @ts-check
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import { bodyImages } from './src/lib/body-images.ts';
import { resolveContentDir } from './src/lib/content-dir.ts';
import { wikilinks } from './src/lib/wikilinks.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const content = resolveContentDir(root);

// Later steps (content.config.ts, wiki.ts, wikilinks) read the same choice.
process.env.WIKI_CONTENT = content.relative;
console.log(`Content: ${content.relative}${content.isSample ? ' (sample set)' : ''}`);

// Astro keeps rendered pages between runs and only re-renders a file that changed
// itself. A link title, or a whole other content folder, would be served stale.
for (const store of ['.astro/data-store.json', 'node_modules/.astro/data-store.json']) {
  rmSync(path.join(root, store), { force: true });
}

export default defineConfig({
  output: 'static',
  // The public build goes beside the full one: see scripts/build-public.mjs.
  outDir: process.env.WIKI_OUT || 'dist',
  // The build-time check measures a cold build without emptying the real cache.
  ...(process.env.WIKI_CACHE_DIR ? { cacheDir: process.env.WIKI_CACHE_DIR } : {}),
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  markdown: {
    // Highlighting themes are coloured; the interface is black and white.
    syntaxHighlight: false,
    processor: satteri({ mdastPlugins: [wikilinks(content.dir), bodyImages] }),
  },
});
