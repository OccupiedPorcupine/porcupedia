// Validates the content folder and prints every problem at once.
import { resolveContentDir } from '../src/lib/content-dir.ts';
import { readContent } from '../src/lib/content-index.ts';
import { buildGraph, formatProblem } from '../src/lib/graph.ts';
import { root } from './run.mjs';

const content = resolveContentDir(root);
console.log(`Content: ${content.relative}${content.isSample ? ' (sample set)' : ''}`);

const { pages, site, problems } = readContent(content.dir);
problems.push(...buildGraph(pages, site).problems);

if (problems.length > 0) {
  for (const problem of problems) console.error(formatProblem(problem));
  console.error(`\n${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log(`${pages.length} pages, no problems`);
