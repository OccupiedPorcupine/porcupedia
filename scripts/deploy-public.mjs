// Sends dist-public/ to a server over SSH and switches to it in one step.
// DEPLOY_HOST (for example user@server) and DEPLOY_DIR come from the
// environment or from .env.deploy, which git ignores. See docs/HOSTING.md.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { root } from './run.mjs';

const env = path.join(root, '.env.deploy');
if (existsSync(env)) process.loadEnvFile(env);

const host = process.env.DEPLOY_HOST ?? '';
const dir = process.env.DEPLOY_DIR ?? '/opt/porcupedia';
if (!/^\w[\w.@-]*$/.test(host)) throw new Error('Set DEPLOY_HOST to where SSH should connect');
if (!/^(\/[\w.-]+)+$/.test(dir)) throw new Error('DEPLOY_DIR must be a plain absolute path');
if (!existsSync(path.join(root, 'dist-public', 'index.html'))) throw new Error("Run 'pnpm build:public' first");

const done = (child, name) =>
  new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${name} failed (${code})`))));
  });

const ssh = (command) => done(spawn('ssh', [host, command], { stdio: 'inherit' }), 'ssh');

async function send(from, names, to) {
  const tar = spawn('tar', ['--no-xattrs', '-C', from, '-czf', '-', ...names], {
    env: { ...process.env, COPYFILE_DISABLE: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const remote = spawn('ssh', [host, `tar -xzf - -C '${to}'`], { stdio: ['pipe', 'inherit', 'inherit'] });
  tar.stdout.pipe(remote.stdin);
  await Promise.all([done(tar, 'tar'), done(remote, 'ssh')]);
}

const release = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
await ssh(`mkdir -p '${dir}/site/releases/${release}'`);
await send(path.join(root, 'dist-public'), ['.'], `${dir}/site/releases/${release}`);
await send(root, ['Dockerfile', 'Caddyfile', 'compose.server.yml'], dir);
await ssh(
  [
    `cd '${dir}/site'`,
    `chmod -R a+rX releases`,
    `ln -sfn releases/${release} next`,
    `mv -Tf next current`,
    `cd '${dir}'`,
    `docker compose -f compose.server.yml up -d --build --wait`,
    // Keep the last three, to go back to.
    `cd site/releases && ls -1 | sort | head -n -3 | xargs -r rm -rf --`,
  ].join(' && '),
);
console.log(`Published release ${release}`);
