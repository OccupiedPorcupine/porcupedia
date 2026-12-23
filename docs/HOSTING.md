# Serving the site on this computer

Caddy runs in Docker and serves the built site at `http://localhost:8080`. It is
reachable from this computer only: the port is bound to `127.0.0.1`. Serving it
from another machine is not covered here.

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
