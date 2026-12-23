// Runs commands without a shell, so that paths with spaces or brackets are safe.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));

export const bin = {
  astro: path.join(root, 'node_modules', 'astro', 'bin', 'astro.mjs'),
  playwright: path.join(root, 'node_modules', '@playwright', 'test', 'cli.js'),
};

/** Runs a Node script and exits with its status if it fails. */
export function node(args, env = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

export const sample = { WIKI_CONTENT: './sample-content' };
