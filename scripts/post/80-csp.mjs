// Gives every page a content security policy that lets its own inline scripts
// run, by hash, and no others. It travels in the page, so any server will do.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { files, out } from '../output.mjs';

const inline = /<script\b(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g;
const data = /\stype="(?:application\/(?:ld\+)?json|importmap)"/;

for (const file of files(out).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const hashes = new Set(
    [...html.matchAll(inline)]
      .filter((m) => !data.test(m[1]))
      .map((m) => `'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`),
  );
  const policy = [
    "default-src 'self'",
    // Search runs WebAssembly.
    `script-src 'self' 'wasm-unsafe-eval' ${[...hashes].join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  const marked = html.replace(/<meta charset="utf-8"\s*\/?>/i, (tag) => `${tag}<meta http-equiv="Content-Security-Policy" content="${policy}">`);
  if (marked === html) throw new Error(`No place for a security policy in ${path.relative(out, file)}`);
  writeFileSync(file, marked);
}
