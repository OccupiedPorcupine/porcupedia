import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { iconBody } from '../../src/lib/icon.ts';
import { findLogo, librarySlug, logoSvg, parseLogo } from '../../src/lib/logo.ts';
import { logoFrames, spritePath } from '../../src/lib/sprite.ts';

const sample = fileURLToPath(new URL('../../sample-content', import.meta.url));
// A folder with no logo files, so that only the library answers.
const none = fileURLToPath(new URL('./no-such-folder', import.meta.url));
const page = (slug: string, title: string, kind = 'technology') => ({ slug, title, kind });

test('names are written the way the library writes them', () => {
  assert.equal(librarySlug('Notepad++'), 'notepadplusplus');
  assert.equal(librarySlug('Node.js'), 'nodedotjs');
  assert.equal(librarySlug('Ruby on Rails'), 'rubyonrails');
});

test('a logo is found by title, then by slug', () => {
  assert.ok(findLogo(none, page('x', 'Linux')));
  assert.ok(findLogo(none, page('linux', 'A title the library has not got')));
  assert.equal(findLogo(none, page('paper-lantern', 'Paper Lantern')), undefined);
});

test('only technologies and services have logos', () => {
  for (const kind of ['concept', 'device', 'app']) assert.equal(findLogo(none, page('linux', 'Linux', kind)), undefined);
});

test('a logo.svg beside the page is used', () => {
  const logo = findLogo(sample, page('postbox-service', 'Postbox', 'service'));
  assert.equal(logo?.paths.length, 1);
  assert.equal(logo?.paths[0]?.evenOdd, true);
});

test('only outlines are taken from a logo file', () => {
  const logo = parseLogo('<svg viewBox="0 0 8 8" onload="x()"><script>x()</script><path fill="#f00" d="M0 0h8v8z"/></svg>');
  assert.deepEqual(logo, { viewBox: '0 0 8 8', paths: [{ d: 'M0 0h8v8z', evenOdd: false }] });
});

test('files that cannot be drawn faithfully are refused', () => {
  assert.throws(() => parseLogo('<svg><path d="M0 0z"/></svg>'), /viewBox/);
  assert.throws(() => parseLogo('<svg viewBox="0 0 8 8"></svg>'), /no paths/);
  assert.throws(() => parseLogo('<svg viewBox="0 0 8 8"><circle r="4"/></svg>'), /plain paths/);
  assert.throws(() => parseLogo('<svg viewBox="0 0 8 8"><path transform="scale(2)" d="M0 0z"/></svg>'), /plain paths/);
});

test('a logo sits in its frame, and everything else keeps its sprite', () => {
  const chip = iconBody('linux', 'technology', true);
  assert.ok(chip.startsWith(`<path d="${logoFrames.technology}"/><use href="/logos/linux.svg#logo" `));
  assert.ok(iconBody('linux', 'service', true).includes(logoFrames.service));
  assert.equal(iconBody('linux', 'technology'), `<path d="${spritePath('linux', 'technology')}"/>`);
  assert.equal(iconBody('linux', 'concept', true), `<path d="${spritePath('linux', 'concept')}"/>`);
});

test('the served file holds one symbol with the outlines', () => {
  const svg = logoSvg({ viewBox: '0 0 8 8', paths: [{ d: 'M0 0h8v8z', evenOdd: true }] });
  assert.match(svg, /<symbol id="logo" viewBox="0 0 8 8"[^>]*><path d="M0 0h8v8z" fill-rule="evenodd"\/><\/symbol>/);
});
