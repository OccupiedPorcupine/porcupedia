// One small file for each page that has a logo, so that a logo drawn many times
// is fetched once, and a page asks only for the logos on it.
import type { APIRoute, GetStaticPaths } from 'astro';
import { resolveContentDir } from '../../lib/content-dir.ts';
import { findLogo, logoSvg, type Logo } from '../../lib/logo.ts';
import { getWiki } from '../../lib/wiki.ts';

export const getStaticPaths = (async () => {
  const { dir } = resolveContentDir(process.cwd());
  return (await getWiki()).items.flatMap(({ slug, data }) => {
    const logo = findLogo(dir, { slug, title: data.title, kind: data.kind });
    return logo ? [{ params: { slug }, props: { logo } }] : [];
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ logo: Logo }> = ({ props }) =>
  new Response(logoSvg(props.logo), { headers: { 'Content-Type': 'image/svg+xml' } });
