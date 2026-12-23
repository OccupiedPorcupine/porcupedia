import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// Each checkout gets its own port, so that several can be tested at once on one
// machine. Set E2E_PORT to choose one.
const folder = createHash('sha256').update(import.meta.dirname).digest().readUInt16BE();
const port = Number(process.env['E2E_PORT']) || 20000 + (folder % 10000);

// CI runs Firefox and WebKit too. Elsewhere, ask with E2E_ALL=1 once they are installed.
const names = process.env['CI'] || process.env['E2E_ALL'] ? ['chromium', 'firefox', 'webkit'] : ['chromium'];
const browsers = { chromium: devices['Desktop Chrome'], firefox: devices['Desktop Firefox'], webkit: devices['Desktop Safari'] };
const projects = [
  ...names.map((name) => ({
    name,
    use: browsers[name as keyof typeof browsers],
    testIgnore: 'hosting.spec.ts',
    grepInvert: /@timing/,
  })),
  // Alone, after the rest: other browsers at work would be counted as slowness.
  { name: 'timing', use: devices['Desktop Chrome'], grep: /@timing/, testIgnore: 'hosting.spec.ts', dependencies: names },
  // Last: starting a container changes the machine's network, and on Linux the
  // browser then drops whatever page it is loading.
  { name: 'hosting', use: devices['Desktop Chrome'], testMatch: 'hosting.spec.ts', dependencies: [...names, 'timing'] },
];

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  projects,
  webServer: {
    command: `node node_modules/astro/bin/astro.mjs preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: { WIKI_CONTENT: './sample-content' },
  },
});
