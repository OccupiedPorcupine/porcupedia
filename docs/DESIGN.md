# Design

The base is an encyclopedia: calm, dense, black on white, text first. The surprise comes from three things that are all still black and white: pixel sprites, crafting recipes, and themes that change what the page is made of.

## Rules

- The interface uses only black, white and neutral greys (red, green and blue equal). Colour appears only inside content images.
- Text contrast is at least 7:1 for body text and 4.5:1 for everything else, in every theme.
- Status and meaning are never shown by shade alone: pair them with a word or shape.
- System fonts only. Headings: a serif stack in the encyclopedia style. Body: a system sans stack. Themes may change both.
- Square corners, 1px rules, no shadows, gradients or glass.
- Works from 320px to very wide screens, with touch, mouse and keyboard, and when printed.
- `prefers-reduced-motion` stops theme motion. GIFs in the content play for everyone.

## Page frame

Header: site mark, name, search, theme picker. Wide screens have a left column with navigation and the table of contents, the article at about 70 characters per line, and the infobox floated right. On small screens the infobox comes straight after the first paragraph and the contents collapse into a `<details>`.

## Article pieces

- **Infobox:** title, large sprite or icon, hero image or animation, then rows: kind, status, source, dates, stats, links.
- **Recipe:** the project's items as bordered slots with sprites, a plus between them, and an arrow to the finished project, as in a crafting table. Item pages show the reverse as **Used in**.
- **Relations:** grouped by relation, each with sprite, name and note, in both directions.
- **Navigation box:** at the foot, other projects in the same categories.

## Pixel sprites

A page with no icon gets a 16 by 16 one-bit sprite generated from its slug: mirrored left to right, always the same for the same slug, drawn as one inline SVG path in `currentColor` with crisp edges. Each page kind has a recognisable silhouette, such as a screen for an app or a gem for a concept, and the slug varies the detail inside it. The sprite sits beside the name wherever the page is linked.

## Logos

A technology or service with a logo shows it in the middle of a thinner chip or cloud, one colour in the theme's ink. The frame stays on the pixel grid; the logo is smoothed, because drawn pixel by pixel in an eight or ten pixel square most are unreadable.

The build writes each logo to `/logos/<slug>.svg` and the drawing points at it, so a logo used many times on a page costs one small cached request.

The logo is `logo.svg` beside the page if there is one, and otherwise the one [Simple Icons](https://simpleicons.org) has under the page's title or slug. Devices, concepts and pages with no logo keep the generated sprite, and a page's own `icon` wins over both. The library's files are CC0; the logos remain their owners' trademarks.

## Themes

Every theme sets the same custom properties from `tokens.css` and may add decoration. No theme changes the HTML or hides content. The picker shows each as a small drawn swatch with its name. The first visit follows the system light or dark setting, with Paper or Ink.

1. **Paper.** The default. White page, black serif headings, hairline rules.
2. **Ink.** The same page as a negative: true black, soft white text.
3. **Broadsheet.** A newspaper front page. Heavy masthead with double rules, justified text in columns on wide screens, drop capital, and images printed as black and white halftone dots until hovered, focused or tapped.
4. **Teletype.** A line printer. One monospaced face on an exact character grid, borders drawn with box characters, headings underlined with `=`, tractor-feed holes down the margins, and sprites shown large and blocky.
5. **Descent.** The page is a mine shaft. The margins begin as open white sky and turn through banded pixel strata to solid black as you scroll, with a depth counter in the margin and lantern light around the current heading. The article stays on a solid panel so reading contrast never changes. It uses CSS scroll-driven animation, and falls back to a still cross-section where that is missing or motion is reduced.
