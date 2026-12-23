// Frontmatter schemas, shared by the Astro collections and `pnpm check:content`.
// `image` is Astro's image() in a build, and a plain string check elsewhere.
import { z } from 'astro/zod';

export const projectKinds = [
  'app', 'tool', 'game', 'bot', 'library', 'site', 'infrastructure', 'research',
  'coursework', 'hackathon', 'experiment',
] as const;
export const statuses = ['active', 'finished', 'paused', 'archived'] as const;
export const visibilities = ['public', 'private', 'local'] as const;
export const relations = [
  'part-of', 'runs-on', 'feeds', 'controls', 'shares-code-with', 'based-on',
  'replaces', 'related-to',
] as const;
export const itemKinds = ['technology', 'service', 'device', 'concept'] as const;

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slug = z.string().regex(slugPattern, 'use lower case letters, digits and hyphens');
const text = z.string().trim().min(1);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'use year-month, such as 2030-01');
const link = z.strictObject({ label: text, url: z.url() });

export type Relation = (typeof relations)[number];

export function projectSchema<I extends z.ZodType>(image: () => I) {
  const picture = z.strictObject({ src: image(), alt: text, caption: text.optional() });
  return z.strictObject({
    title: text,
    summary: text.max(160),
    kind: z.enum(projectKinds),
    status: z.enum(statuses),
    visibility: z.enum(visibilities),
    started: month.optional(),
    updated: month.optional(),
    icon: image().optional(),
    hero: picture.optional(),
    stats: z.array(z.strictObject({ label: text, value: z.coerce.string() })).max(8).default([]),
    builtWith: z.array(slug).default([]),
    related: z
      .array(z.strictObject({ project: slug, relation: z.enum(relations), note: text.optional() }))
      .default([]),
    credits: z
      .array(z.strictObject({ name: text, url: z.url().optional(), role: text.optional() }))
      .default([]),
    links: z.array(link).default([]),
    gallery: z.array(picture).default([]),
    categories: z.array(slug).min(1),
  });
}

export function itemSchema<I extends z.ZodType>(image: () => I) {
  return z.strictObject({
    title: text,
    summary: text.max(160),
    kind: z.enum(itemKinds),
    icon: image().optional(),
    links: z.array(link).default([]),
    categories: z.array(slug).default([]),
  });
}

export const siteSchema = z.strictObject({
  title: text.default('Porcupedia'),
  tagline: z.string().default(''),
  featured: z.array(slug).default([]),
});

export type SiteData = z.infer<typeof siteSchema>;
