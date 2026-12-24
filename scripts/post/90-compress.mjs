// Writes .br and .gz copies of the text files, for the server to send as they
// are. Images and the search index are compressed already.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { files, out } from '../output.mjs';

for (const file of files(out).filter((f) => /\.(html|css|js|json|svg|xml|txt)$/.test(f))) {
  const source = readFileSync(file);
  if (source.length < 512) continue;
  writeFileSync(`${file}.br`, brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
  writeFileSync(`${file}.gz`, gzipSync(source, { level: 9 }));
}
