# Taking screenshots

`pnpm capture` reads `capture.json` in the content folder and saves each image beside its page. Start the thing you want to photograph yourself: the script only visits it. It never starts, stops or changes a project, and each capture opens an empty browser, so no sign-in state is read or kept.

```sh
pnpm capture --dry-run          # list what would be taken
pnpm capture                    # take what is missing
pnpm capture --force            # replace existing files too
pnpm capture --only paper-lantern
```

It needs Playwright's Chromium (`pnpm exec playwright install chromium`), and `ffmpeg` for recordings.

## capture.json

A list of entries. This example is fictional.

```json
[
  {
    "page": "paper-lantern",
    "name": "settings.png",
    "url": "http://localhost:5173/settings",
    "viewport": { "width": 1280, "height": 800 },
    "scheme": "dark",
    "steps": [{ "click": "#advanced" }, { "wait": ".sliders" }],
    "blur": [".account-name"],
    "hide": [".debug-banner"]
  },
  {
    "page": "paper-lantern",
    "name": "flicker.gif",
    "file": "demo/lantern.html",
    "viewport": { "width": 640, "height": 480 },
    "record": { "seconds": 4 },
    "steps": [{ "wait": 500 }, { "click": "#light" }]
  }
]
```

| Field | Meaning |
| --- | --- |
| `page` | Slug of an existing project or item page |
| `name` | File to write in that page's folder: `.png`, `.jpg`, `.webp`, or `.gif` for a recording |
| `url` or `file` | An `http` or `https` address, or an HTML file, relative to the content folder. Exactly one |
| `viewport` | Default 1280 by 800 |
| `scheme` | `light` (default) or `dark` |
| `steps` | Done in order before the shot, or during the recording |
| `hide`, `blur` | CSS selectors to make invisible or unreadable |
| `record` | `seconds` (at most 12) and optional `fps` (default 10) |

Steps are `{ "click": selector }`, `{ "type": { "selector": …, "text": … } }`, `{ "press": "Enter" }`, `{ "wait": milliseconds or selector }` and `{ "scroll": pixels or selector }`.

A still is taken once the page has loaded and stopped changing, so a chart drawn by a script or filled from live data is there. A page that keeps moving is taken after about three seconds. An image that is one single colour is reported as failed and not saved.

Stills are saved at most 1600 pixels wide, and GIFs at most 960 pixels wide and 8 MB.

## Before you keep an image

Look at it. It must show no secrets, tokens, addresses, account names, private messages or other people's details.

- Photograph demo data where you can, instead of blurring real data.
- A `hide` or `blur` selector that matches nothing fails the capture and saves nothing, so a typing mistake cannot leave something showing.
- Selectors do not reach into shadow roots, and are checked only in the top document, not in frames.
- An entry that does not answer, or answers with an error, is reported and skipped. The command then exits with an error.

Then add the image to the page as `hero`, to `gallery`, or in the body. See `CONTENT.md`.
