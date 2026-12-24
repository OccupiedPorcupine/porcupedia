# Writing content

Everything here is about files in the content folder. The real one, `content/`, is ignored by git and must stay that way. `sample-content/` has the same shape with fictional pages.

```text
content/
  projects/<slug>/index.md     one project, with its images beside it
  items/<slug>/index.md        a technology, service, device or concept
  site.json                    site title, tagline, featured project slugs
  capture.json                 optional: screenshots to take, see CAPTURE.md
```

Slugs are lower case letters, digits and hyphens, and unique across projects and items. Files and folders whose names start with `_` are ignored.

## Project frontmatter

```yaml
title: Paper Lantern
summary: One plain sentence, at most 160 characters.
kind: app          # app, tool, game, bot, library, site, infrastructure, research, coursework, hackathon, experiment
status: active     # active, finished, paused, archived
visibility: local  # public, private, local: where the source code lives
started: 2030-01   # year-month, optional
updated: 2030-06   # year-month, optional
icon: ./favicon.svg   # the project's own favicon, see below; without an icon a pixel sprite is generated
hero: { src: ./hero.gif, alt: What it shows, caption: Optional }   # optional
stats:             # optional: extra infobox rows, at most 8
  - { label: Platform, value: macOS }
builtWith: [paper, candle]        # item slugs, the "recipe"
related:                          # optional
  - { project: tide-clock, relation: feeds, note: Sends it the moon phase }
credits:                          # optional: teammates, upstream projects
  - { name: Original project, url: https://example.com, role: Upstream }
links:                            # optional
  - { label: Source, url: https://example.com }
gallery:                          # optional
  - { src: ./settings.png, alt: The settings screen, caption: Settings }
categories: [lighting]            # one or more category slugs
```

`relation` is one of `part-of`, `runs-on`, `feeds`, `controls`, `shares-code-with`, `based-on`, `replaces`, `related-to`. Write each relation once, on the project it reads naturally from. The other page shows it automatically in reverse, for example "Fed by".

## Project icons

A project with a favicon of its own uses it as its `icon`: copy the file beside `index.md`, unchanged and in its own colours. Without one, leave `icon` out and the page gets its pixel sprite.

- Look for the `<link rel="icon">` in the project's HTML, or its framework's equivalent such as `app/favicon.ico` or `app/icon.svg`. A `data:` link holds the whole SVG, percent-encoded: decode it into `favicon.svg`.
- A framework's default does not count, such as `vite.svg` or the `favicon.ico` that Next.js creates. Neither does a blank placeholder, or one that belongs to someone else's code kept inside the project.
- `.ico` is not supported: use the SVG or PNG the project also ships, or convert it to PNG.
- Check it at link size and infobox size on Paper and on Ink. If it is dark on a clear background and vanishes on Ink, use the project's app icon with a background instead.

## Item frontmatter

`title`, `summary`, `kind` (`technology`, `service`, `device`, `concept`), and optional `icon`, `links`, `categories`. An item page may have no body: the engine lists every project it is used in.

A `technology` or `service` gets its real logo without any setting when its title or slug matches [Simple Icons](https://simpleicons.org). Otherwise, or to choose another, put `logo.svg` beside `index.md`: it needs a `viewBox` and plain `<path>` outlines (no shapes or transforms), and is drawn in one colour. Note where you got it and check its licence.

## Body

Plain Markdown. Start headings at `##`. A project article usually has: an opening paragraph that says what it is, **What it does**, **How it works**, **History**, **Trivia**. Leave out a section that has nothing to say.

- `[[slug]]` links to a page with its icon and title. `[[slug|other words]]` changes the text. A link to a page that does not exist fails the build.
- `![Alt text](./file.png)` places an image. Every image needs alt text that says what it shows.

## Images and animation

PNG, JPG, WebP, SVG, GIF or animated WebP, as `icon`, `hero`, in `gallery` or in the body. An SVG is shown as it is, so keep it black and white or know that it will show in colour, and give it a `width` and `height`. A GIF or animated WebP gets a small mark and is held on a still frame, with a button to play it, for readers who ask for reduced motion. The still is the first frame, or a later one when the first is nearly blank. Any picture that is a link to its file opens over the page. An animated `icon` is always drawn as its first frame. Use a GIF for anything that is easier to show than say: at most 12 seconds, 960 pixels wide and 8 MB. Screenshots are 1600 pixels wide or less.

Before saving a screenshot, check that it shows no secrets, tokens, addresses, account names, private messages or other people's details. The site may later be reachable from other devices.
