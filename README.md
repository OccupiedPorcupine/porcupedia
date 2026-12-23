# Porcupedia

A small, fast, static wiki engine for documenting a collection of projects. It reads like Wikipedia, explains things with icons, images and animations like a game wiki, and stays strictly black and white.

**This repository holds the engine only.** Wiki pages, screenshots and other media live in a git-ignored `content/` folder on the machine that hosts the site. A small fictional set in `sample-content/` lets anyone build, test and develop without the real pages.

![A project article with an infobox, a contents list and a drawing](docs/images/article.png)

The pictures here are of the fictional sample pages.

| The relationship map | Teletype theme | Descent theme |
| --- | --- | --- |
| ![Projects as boxes joined by lines](docs/images/map.png) | ![An article set like a typed printout](docs/images/teletype.png) | ![The main page between pixel skies](docs/images/descent.png) |

## Setup

You need Node 22.23.4 or newer and pnpm 11. `corepack enable` provides the pnpm version this repository names.

```sh
pnpm install
pnpm dev
```

The site is then at <http://localhost:4321>, showing the sample pages.

## Your own pages

Make a `content/` folder with the same shape as `sample-content/`: a `site.json`, one folder per project in `projects/` and one per item in `items/`. Start from a copy and replace the sample pages. [docs/CONTENT.md](docs/CONTENT.md) describes every field. As soon as `content/` holds a project, it is what gets built. Git ignores it.

```sh
pnpm check:content   # lists every problem in your pages
pnpm build           # writes the site to dist/
```

## Keep it running

With Docker installed, this serves the built site at <http://localhost:8080>, to this computer only, and brings it back after a restart. [docs/HOSTING.md](docs/HOSTING.md) covers updating and stopping it.

```sh
docker compose up -d
```

## Screenshots of your projects

`pnpm capture` photographs running projects for their pages. See [docs/CAPTURE.md](docs/CAPTURE.md).

## Working on the engine

```sh
pnpm exec playwright install chromium   # once
pnpm verify
```

`verify` type checks, runs the unit tests, times a build of 80 generated projects and runs the browser tests against the sample pages. It replaces `dist/`, so run `pnpm build` again before publishing your own pages. CI also runs the browser tests in Firefox and WebKit and scores two pages with Lighthouse.

## Documents

| Document | Read it for |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, commands, file ownership, performance budget |
| [docs/CONTENT.md](docs/CONTENT.md) | How pages are written: folders, frontmatter, links, media |
| [docs/DESIGN.md](docs/DESIGN.md) | Layout, the five themes, pixel sprites, accessibility |
| [AGENTS.md](AGENTS.md) | Rules for contributors, human or not |
