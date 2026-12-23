import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export interface ContentDir {
  /** Absolute path of the content folder. */
  dir: string;
  /** Path relative to the repository root, with forward slashes, starting `./` or `../`. */
  relative: string;
  isSample: boolean;
}

/** True when the folder holds at least one `projects/<slug>/index.md`. */
function hasProject(dir: string): boolean {
  const projects = path.join(dir, 'projects');
  if (!existsSync(projects)) return false;
  return readdirSync(projects).some(
    (name) => !name.startsWith('_') && existsSync(path.join(projects, name, 'index.md')),
  );
}

export function resolveContentDir(root: string, env = process.env['WIKI_CONTENT']): ContentDir {
  const chosen = env || (hasProject(path.join(root, 'content')) ? 'content' : 'sample-content');
  const dir = path.resolve(root, chosen);
  if (!existsSync(dir)) throw new Error(`Content folder not found: ${chosen}`);
  const rel = path.relative(root, dir).split(path.sep).join('/');
  return {
    dir,
    relative: rel.startsWith('..') ? rel : `./${rel}`,
    isSample: dir === path.resolve(root, 'sample-content'),
  };
}
