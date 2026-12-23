# Architecture

## Stack

| Part | Choice | Why |
| --- | --- | --- |
| Generator | Astro 7, static output | Ships no JavaScript unless a component asks for it |
| Pages | Plain Markdown with typed frontmatter | Easy to write; mistakes fail the build |
| Markdown | Astro's default Sätteri processor | Fast; `[[wiki links]]` need one small plugin |
| Images | `astro:assets` with sharp | Responsive WebP. Animated GIFs come out as animated WebP |
| Search | Pagefind | Index is built after the site and loaded only when search opens |
| Serving | Caddy in Docker | Serves the built folder on this computer. Hosting on a server is a later, separate issue |
| Tests | Node test runner, Playwright, axe | |

Node 22.23.4 or newer, pnpm. Everything must work from a folder whose path contains spaces and square brackets, for example `/tmp/[01] my dir/porcupedia`. Always build paths with `node:path` and `fileURLToPath`, and never pass an absolute path to a glob without escaping it.

### Checked before this was written

With Astro 7.5.3 in a folder with spaces and brackets in its path: the `glob()` loader reads a relative base chosen by an environment variable, `image()` in the schema resolves files next to the page, a two second GIF became an animated WebP with all frames, and an mdast plugin with a `text` visitor returning `{ rawHtml }` turned `[[slug|Label]]` into a link. Astro 7 does not use remark plugins by default, so older examples do not apply.

## Content source

`WIKI_CONTENT` picks the content folder, relative to the repository root. The default is `./content` when it exists and has at least one project, otherwise `./sample-content`. Tests and CI always set `WIKI_CONTENT=./sample-content`. The build prints which one it used.

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | Dev server on port 4321 |
| `pnpm build` | `astro build`, then every `scripts/post/*.mjs` in name order |
| `pnpm preview` | Serves `dist/` on port 4321 |
| `pnpm check:content` | Validates the content folder and prints every problem at once |
| `pnpm capture` | Takes screenshots listed in the content folder |
| `pnpm test` | Unit tests (`tests/unit`) |
| `pnpm e2e` | Playwright tests (`tests/e2e`) against a sample build |
| `pnpm verify` | Type check, unit tests, build time of 80 projects, sample build, e2e |

## Routes

| Route | Page |
| --- | --- |
| `/` | Main page |
| `/wiki/<project>/` | Project article |
| `/item/<item>/` | Item article: a technology, service, device or concept |
| `/category/<category>/` | Category listing |
| `/all/` | Every page, A to Z |
| `/map/` | Relationship map |
| `/search/` | Full search page |
| `/404.html` | Not found |

## Shared modules


- `src/lib/wiki.ts`: `getWiki()` loads everything once and returns projects, items, categories, and the derived graph: `linksFrom(slug)`, `linksTo(slug)`, `usedIn(itemSlug)`. An unknown reference is an error naming the file and field. `href(ref)` is the only way to build an internal URL.
- `src/components/Icon.astro`: `slug`, `size` (16, 24, 32, 64, 128), optional `label`.
- `src/components/PageLink.astro`: `slug`, optional `label`: icon plus link.
- `src/components/Media.astro`: `src`, `alt`, optional `caption`, `priority`.
- `src/layouts/Base.astro`: the page frame. Loads tokens, base styles and themes, with slots `default` and `aside`.

## File ownership

| Area | Files |
| --- | --- |
| Foundation | root config, `src/content.config.ts`, `src/lib/wiki.ts`, `src/layouts/`, `src/styles/{tokens,base}.css`, `src/components/{PageLink,Header,Footer}.astro`, `sample-content/`, `scripts/{build,check-content}.mjs`, `.github/` |
| Articles | `src/pages/wiki/`, `src/pages/item/`, `src/components/article/`, `src/styles/article.css` |
| Sprites and links | `src/lib/sprite.ts`, `src/lib/wikilinks.ts`, `src/components/Icon.astro`, `src/styles/links.css` |
| Themes | `src/styles/themes/`, `src/components/ThemePicker.astro`, `src/scripts/theme.ts` |
| Main page and listings | `src/pages/{index,all,404}.astro`, `src/pages/category/`, `src/components/listing/`, `src/styles/listing.css` |
| Map | `src/pages/map.astro`, `src/lib/map-layout.ts`, `src/components/map/`, `src/styles/map.css` |
| Search | `src/pages/search.astro`, `src/components/SearchBox.astro`, `src/scripts/search.ts`, `src/styles/search.css`, `scripts/post/10-search.mjs` |
| Media and capture | `src/components/Media.astro`, `src/styles/media.css`, `scripts/capture.mjs`, `docs/CAPTURE.md` |
| Hosting | `Dockerfile`, `Caddyfile`, `compose.yml`, `docs/HOSTING.md` |

Each area owns the tests named after it, such as `tests/unit/sprite.test.ts` or `tests/e2e/themes.spec.ts`.

## Performance budget

Measured on a built article page from the sample set, compressed:

- HTML and CSS together: 40 KB or less.
- JavaScript before search is opened: 4 KB or less, and the page is complete without any.
- No layout shift from images: every image has dimensions.
- Images below the first screen are lazy. The largest first-screen image is eager with high fetch priority.
- No requests to another origin.
- A cold build of 80 projects takes 30 s or less.
- Lighthouse on mobile settings: 95 or more in every category, for the main page and an article.

`tests/e2e/budget.spec.ts`, `tests/build-time.mjs` and `scripts/lighthouse.mjs` check these. Lighthouse runs in CI.
