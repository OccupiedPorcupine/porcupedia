# Serving the site on this computer

Caddy runs in Docker and serves the built site at `http://localhost:8080`. It is
reachable from this computer only: the port is bound to `127.0.0.1`. That is the
whole wiki. For a site that others can reach, see
[A public site](#a-public-site).

You need Docker with Compose, and the site's dependencies installed
(`pnpm install`).

## Start

```sh
pnpm build
docker compose up -d
```

It starts again by itself after a restart of the computer or of Docker, unless
you stopped it.

## Update after a change

```sh
pnpm build
docker compose up -d
```

The same two commands. The running site does not read `dist/`: `up` first copies
`dist/` into a new folder in a Docker volume and then switches to it in one step.
So a build in progress, a failed build, or `pnpm verify` building the sample
pages never changes what is being served. Only `docker compose up` does.

## Stop

```sh
docker compose down
```

## Old copies

Every `up` keeps the copy it replaced, so the volume grows by the size of the
site each time. To clear them, stop with `docker compose down -v`, which deletes
the volume, then start again.

## Change the port

Put this in a file named `.env` beside `compose.yml`, then run
`docker compose up -d`:

```sh
WIKI_PORT=9000
```

## What is cached

Files in `/_astro/` carry a hash in their names and are cached for a year.
Everything else, including search, is checked with the server on each visit and
only downloaded again when it has changed.

## When something is wrong

- `dist/ has no site`: run `pnpm build`, then `up` again.
- `port is already allocated`: choose another `WIKI_PORT`.
- `docker compose logs` shows what Caddy and the publishing step printed.

## A public site

The public site is a second build that holds only the pages you allow. The full
wiki on this computer does not change.

### Say what is public

Nothing is public until `publish.json` in the content folder says so:

```json
{
  "rule": "public-source",
  "include": [],
  "exclude": [],
  "credits": false,
  "hide": [],
  "allowMentions": []
}
```

| Field | Meaning |
| --- | --- |
| `rule` | `listed`: only the projects in `include`. `public-source`: also every project with `visibility: public`. `all`: every page. |
| `include`, `exclude` | Page names (folder names). `exclude` wins. |
| `credits` | Credits name other people, so they are dropped unless this is `true`. |
| `hide` | Other names to keep out, such as a teammate or their account. Links and credits containing one are dropped. |
| `allowMentions` | Titles or names of left-out pages that are also ordinary words. |

Items are published when a public page uses them. Relations, recipes and
featured entries that point at a left-out page are dropped.

The build stops if public text still names a left-out project, an excluded item
or a dropped credit, also when its words are joined, as in `quiet-harbour-api`, a
category or a file name. Fix it in one of two ways, neither of which changes the
full wiki:

- Wrap the words in `<!-- private -->` and `<!-- /private -->`. The public build
  cuts them.
- Put a `public.md` beside the page's `index.md`. The public build uses it in
  place of `index.md`, frontmatter and all.

The check reads text only. **Look at every screenshot yourself** for names,
addresses and other people's details, and read the links of each public page.

### Build and look

```sh
pnpm build:public
```

It prints what went in and what was left out, and writes `dist-public/`. Add
`--sample` to try it on the sample pages.

### Send it to the server

The server needs SSH access, Docker with Compose, and `tar`. Put this in
`.env.deploy`, which git ignores:

```sh
DEPLOY_HOST=user@server
DEPLOY_DIR=/opt/porcupedia
```

```sh
pnpm deploy:public
```

It copies the site into a new folder, switches to it in one step and keeps the
last three. The container listens on `127.0.0.1:8090` on the server. Put a
tunnel or reverse proxy that provides HTTPS in front of it: with Cloudflare
Tunnel, add a public hostname whose service is `http://localhost:8090`.

Search engines are asked not to list the site. To allow it, set
`ROBOTS_TAG=all` in a `.env` file in `DEPLOY_DIR` on the server.

To take the site down, run `docker compose -f compose.server.yml down` in
`DEPLOY_DIR`.
