import { createHash } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// Each checkout gets its own port, so that several can be tested at once on one
// machine. Set E2E_PORT to choose one.
const folder = createHash('sha256').update(import.meta.dirname).digest().readUInt16BE();
const port = Number(process.env['E2E_PORT']) || 20000 + (folder % 10000);

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'], testIgnore: 'hosting.spec.ts' },
    // CI runs these too. Elsewhere, ask with E2E_ALL=1 once they are installed.
    ...(process.env['CI'] || process.env['E2E_ALL']
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'], testIgnore: 'hosting.spec.ts' },
          { name: 'webkit', use: devices['Desktop Safari'], testIgnore: 'hosting.spec.ts' },
        ]
      : []),
    // After the rest: starting a container changes the machine's network, and on
    // Linux the browser then drops whatever page it is loading.
    { name: 'hosting', use: devices['Desktop Chrome'], testMatch: 'hosting.spec.ts', dependencies: ['chromium'] },
  ],
  webServer: {
    command: `node node_modules/astro/bin/astro.mjs preview --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    env: { WIKI_CONTENT: './sample-content' },
  },
});
