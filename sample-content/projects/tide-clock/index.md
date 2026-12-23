---
icon: ./tick.gif
title: Tide Clock
summary: A wall clock with one hand that points at the height of a pretend sea.
kind: tool
status: finished
visibility: public
started: 2029-03
updated: 2029-11
hero: { src: ./face.png, alt: A round clock face with a single hand }
builtWith: [brass-gear, moon-phase]
related:
  - { project: moth-post, relation: controls, note: Tells it when to send }
  - { project: pebble-patience, relation: related-to }
links:
  - { label: Source, url: 'https://example.com/tide-clock' }
gallery:
  - { src: ./dial.svg, alt: A drawing of the dial with its two tide marks, caption: The dial }
categories: [instruments]
---

The **Tide Clock** turns the [[moon-phase]] into a single hand. It uses one [[brass-gear]].

## What it does

High water at the top, low water at the bottom.

![The hand swinging from high water to low](./swing.gif)
