import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  byLetter, dayNumber, groupBy, letterOf, ofTheDay, plural, recent, rotation, sentenceList,
} from '../../src/components/listing/listing.ts';

const page = (title: string, started?: string, updated?: string) => ({ data: { title, started, updated } });

test('what rotates depends only on the day', () => {
  assert.equal(dayNumber(new Date('1970-01-02T23:59:59Z')), 1);
  assert.deepEqual([0, 1, 2, 3].map((day) => ofTheDay(['a', 'b', 'c'], day)), ['a', 'b', 'c', 'a']);
  assert.equal(ofTheDay([], 5), undefined);
  assert.deepEqual(rotation(['a', 'b', 'c', 'd', 'e'], 1, 2), ['c', 'd']);
  assert.deepEqual(rotation(['a', 'b', 'c'], 2, 2), ['b', 'c']);
  assert.deepEqual(rotation(['a'], 9, 4), ['a']);
  assert.deepEqual(rotation([], 9, 4), []);
});

test('recent pages are newest first, by update then start, without undated ones', () => {
  const list = [page('B', '2030-01'), page('Old', '2029-01', '2029-02'), page('A', '2030-01'), page('None')];
  assert.deepEqual(recent(list, 9).map((p) => p.data.title), ['A', 'B', 'Old']);
  assert.equal(recent(list, 1).length, 1);
});

test('groups follow the given order and empty ones are dropped', () => {
  assert.deepEqual(groupBy(['x', 'y', 'z'] as const, ['z', 'x', 'z'] as const, (v) => v), [
    { key: 'x', entries: ['x'] },
    { key: 'z', entries: ['z', 'z'] },
  ]);
});

test('letters ignore accents and put other characters first', () => {
  assert.equal(letterOf('Éclair'), 'E');
  assert.equal(letterOf('3D lantern'), '#');
  const groups = byLetter([page('beta'), page('Alpha'), page('2 moths'), page('Bell')]);
  assert.deepEqual(groups.map((g) => [g.letter, g.id, g.entries.length]), [
    ['#', 'letter-other', 1],
    ['A', 'letter-a', 1],
    ['B', 'letter-b', 2],
  ]);
});

test('counts read as a sentence', () => {
  assert.equal(plural(1, 'category', 'categories'), '1 category');
  assert.equal(plural(0, 'item'), '0 items');
  assert.equal(sentenceList(['a']), 'a');
  assert.equal(sentenceList(['a', 'b', 'c']), 'a, b and c');
});
