// Lighthouse, on mobile settings, for the main page and an article of a running
// server: `node scripts/lighthouse.mjs http://localhost:8080`. It is fetched with
// `pnpm dlx`, so that it is not a dependency of the site. The server asks search
// engines to stay away on purpose, so that one audit is left out.
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:8080';
const paths = process.argv.length > 3 ? process.argv.slice(3) : ['/', '/wiki/paper-lantern/'];
let failed = false;

for (const route of paths) {
  const json = execFileSync(
    'pnpm',
    ['dlx', 'lighthouse@13.9.1', base + route, '--output=json', '--quiet', '--skip-audits=is-crawlable', '--chrome-flags=--headless=new --no-sandbox'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CHROME_PATH: chromium.executablePath() } },
  );
  const { categories, audits } = JSON.parse(json);
  for (const { title, score, auditRefs } of Object.values(categories)) {
    console.log(`${route}  ${title}: ${Math.round(score * 100)}`);
    if (score >= 0.95) continue;
    failed = true;
    for (const { id, weight } of auditRefs) {
      if (weight > 0 && audits[id].score !== null && audits[id].score < 0.9) console.log(`    ${audits[id].title}`);
    }
  }
}
if (failed) {
  console.error('Every category must score 95 or more.');
  process.exit(1);
}
