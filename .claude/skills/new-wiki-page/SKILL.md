---
name: new-wiki-page
description: Create a new page in this wiki, either a project article or an item page for a technology, service, device or concept. Use when asked to add, write or document a project or item in the wiki.
---

# New wiki page

A page is `content/projects/<slug>/index.md` or `content/items/<slug>/index.md`, with its images beside it.

## Rules

- **Page text and images stay in `content/`.** It is git-ignored. Nothing from it, including project names, goes into a commit, branch name, issue, pull request, test or screenshot. Never use `git add -f`. See `AGENTS.md`.
- **Every fact comes from the project itself**: its code, documents and git history. Leave out what you cannot confirm. Do not guess status, dates, numbers or who did what.
- **No secrets on a page**: no keys, tokens, addresses, hostnames, account names, private messages or other people's details. Do not open or copy from environment files, state or session files, databases, logs, chat exports, résumés or journals.
- **Ask the user before putting any personal detail on a page or anywhere public**, other than their email address and GitHub account.
- **Never change the project you are documenting.** If it must be run for a screenshot, run a copy with made-up data.

## 1. Read before writing

1. `docs/CONTENT.md`: every frontmatter field, the allowed values, links and image limits. It wins over this file if they differ.
2. `content/_style.md` and `content/_inventory.md`, where they exist: category list, agreed slugs, sources, status and privacy notes, and projects that are left out or need the user's permission first.
3. Two or three existing pages in `content/`, to match their tone and categories.
4. The project's own files.

Run `pnpm check:content`. It must print `Content: ./content`. If it says `(sample set)`, you are in a clone or worktree without the real pages: find the checkout that holds `content/`, or ask. Do not write real pages into `sample-content/`.

Ask before writing about work that belongs to an employer or client, or to someone else's private repository.

## 2. Choose the slug

Use the slug in `_inventory.md` if the project is listed there. Otherwise take a short name in lower case, digits and hyphens, unused by any project or item, and add the project to the inventory if there is one.

## 3. Write the page

Start a project page from this and delete what you cannot fill:

```markdown
---
title: "<Name>"
summary: "<One plain sentence, 160 characters at most.>"
kind: <see docs/CONTENT.md>
status: <see docs/CONTENT.md>
visibility: <where the source lives: public, private or local>
started: <year-month, from git history>
updated: <year-month, from git history>
builtWith: [<item slugs>]
related:
  - { project: <slug>, relation: <relation>, note: <optional> }
categories: [<category slugs>]
icon: ./favicon.svg
---

**<Name>** is … (what it is and who it is for, in a few sentences)

## What it does

## How it works

## History

## Trivia
```

`sample-content/projects/paper-lantern/index.md` shows the fields in use.

**Icon:** if the project has a favicon of its own, copy it beside `index.md` and point `icon` at it; otherwise delete the `icon` line. A framework's default, such as Vite's or Next.js's, is not the project's own. **Project icons** in `docs/CONTENT.md` says where to look and what to check.

- Write plainly, for someone who has never seen the project. Use the words the project uses.
- Leave out a section that has nothing to say. Use a table where it is clearer than prose, and add a section such as **Results** if the project has measured ones.
- Link a `Source` only when the repository is public.
- Credit teammates and upstream projects in `credits`. If the project is a fork or built on someone else's work, say so in the opening paragraph and say what was added here.

## 4. Link it to the rest of the wiki

- `builtWith` lists the items the project is made of. Only use slugs that exist in `content/items/`.
- In the body, write `[[slug]]` or `[[slug|words]]` where a related project or item first comes up. A link shows the page's title, so use `|words` when the sentence needs other wording or capitals.
- `related` joins projects. Write each relation on one page only, the one it reads naturally from; the other page shows it in reverse.
- If an existing page should link to the new one in its text, add the link there.
- Add to `featured` in `content/site.json` only if the user asks.

### New item pages

If the project needs an item that does not exist, ask before adding it, unless the user asked for that item. An item needs `title`, `summary`, `kind` and usually `categories`, and may have no body.

A `technology` or `service` shows its real logo inside the chip or cloud, so do not give it an `icon`, which would replace that symbol. The logo is found by the title, then the slug, on [Simple Icons](https://simpleicons.org). If none is found, or it is the wrong brand, put the official one-colour `logo.svg` beside `index.md`; `docs/CONTENT.md` says what the file may contain. Open the page and check that the logo is the right one. A device or concept keeps its generated symbol.

## 5. Add pictures where they help

Add one when it shows something faster than words: the main screen, an animation of how something moves, or a diagram of how parts connect. Skip decoration.

- Use the project's own images, but only ones the user or their team made. Credit others or leave them out.
- **Screenshots and GIFs:** describe them in `content/capture.json` and run `pnpm capture --only <slug>`. See `docs/CAPTURE.md`.
- **A page that names an image fails `pnpm check:content` with `missing file` until the image exists.** That is expected: capture first, then check. Capturing does not need the check to pass.
- **To retake one image**, delete that file and run `pnpm capture --only <slug>`, which takes only what is missing. `--force` cannot pick one image: it replaces every image listed for the pages it runs on.
- **When the documented project is this wiki**, never photograph the site with the real pages. Clone this repository into a new folder outside this one. It has no `content/`, so it builds the fictional sample set: run `pnpm install`, `pnpm build` and `pnpm preview` there. Then, back in this checkout, capture from the address the preview printed. If port 4321 was taken, check that the address is that clone's site and not another one. Stop it afterwards with Ctrl+C, or with `pnpm exec astro preview stop` in that clone if it was left running in the background.
- **Diagrams:** the site does not draw diagrams from text such as Mermaid, so make an image. One way: write an HTML file in `content/_diagrams/` in black, white and grey, and capture it with a `capture.json` entry that uses `file`, with a `viewport` that fits the drawing. Say in the caption if a picture is an illustration rather than a real screen.
- Place images with `hero`, `gallery` or `![What it shows](./file.png)`. All need alt text. Sizes and formats are in `docs/CONTENT.md`.
- **Open every image and look at it** before keeping it. Check for secrets, real names, addresses, notifications and other windows.
- **Look at a GIF frame by frame.** Split it into a temporary folder, open every frame, then delete the folder:

  ```sh
  frames=$(mktemp -d)
  ffmpeg -loglevel error -i content/projects/<slug>/<name>.gif -fps_mode passthrough "$frames/%03d.png"
  echo "$frames"
  ```
- **Tell the user when a picture shows the names of private or local projects**, such as a map, a list or search results: say which picture and which names. They may host the site publicly later.

## 6. Check and rebuild

```sh
pnpm check:content   # must print "Content: ./content" and no problems
pnpm build
docker compose up -d # publishes the new build to the local site
```

Run these only in the checkout that holds `content/`. `docker compose up` from another clone or worktree can replace the running site with that copy's pages.

Then open the new page at `http://localhost:<port>/wiki/<slug>/` (items are under `/item/`) and check the links, images and infobox. The port is `WIKI_PORT` in `.env`, or 8080 without one; `docker compose port web 8080` prints it. See `docs/HOSTING.md` if the site does not start. Without Docker, `pnpm preview` serves the build at `http://localhost:4321`.

Run `git status` last: nothing from `content/` may appear.

Tell the user which page you added, what you left out because you could not confirm it, which pictures show private or local project names, and anything you need them to decide.
