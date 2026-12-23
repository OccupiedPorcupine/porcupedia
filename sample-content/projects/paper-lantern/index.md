---
title: Paper Lantern
summary: A desk lamp that changes its glow with the phase of an imaginary moon.
kind: app
status: active
visibility: local
started: 2030-01
updated: 2030-06
icon: ./icon.png
hero: { src: ./hero.gif, alt: A paper lantern whose flame flickers, caption: The flicker is deliberate. }
stats:
  - { label: Platform, value: Desk }
  - { label: Candles, value: 3 }
builtWith: [paper, candle, moon-phase, glow-script]
related:
  - { project: tide-clock, relation: feeds, note: Sends it the moon phase }
  - { project: lighthouse-shelf, relation: runs-on }
credits:
  - { name: The Folding Society, url: 'https://example.com/folding', role: Paper pattern }
links:
  - { label: Website, url: 'https://example.com/lantern' }
gallery:
  - { src: ./settings.png, alt: A settings panel with three sliders, caption: Settings }
categories: [lighting, desk-toys]
---

**Paper Lantern** is a small lamp folded from one sheet of [[paper]]. It reads the [[moon-phase|phase of the moon]] and dims to match.

## What it does

It glows. On a full moon it glows the most.

![A diagram of the three folds that make the lantern body](./folds.png)

## How it works

A [[candle]] sits inside, and a few lines of [[glow-script]] decide how far the shutter opens.

```js
// Not a link: [[inside-code]]
const opening = Math.round(phase * 100);
```

## History

The first version burned down. The second did not.

## Trivia

- It is related to [[tide-clock|a clock that measures tides]] on the same shelf.
