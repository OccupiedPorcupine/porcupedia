import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { resolveContentDir } from './lib/content-dir.ts';
import { itemSchema, projectSchema } from './lib/schema.ts';

const content = resolveContentDir(process.cwd()).relative;

const load = (folder: string) =>
  glob({
    base: `${content}/${folder}`,
    pattern: ['*/index.md', '!_*/**'],
    // The folder name is the slug.
    generateId: ({ entry }) => entry.split('/')[0]!,
  });

export const collections = {
  projects: defineCollection({ loader: load('projects'), schema: ({ image }) => projectSchema(image) }),
  items: defineCollection({ loader: load('items'), schema: ({ image }) => itemSchema(image) }),
};
