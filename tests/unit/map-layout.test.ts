import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutMap, nodeHeight, nodeWidth, type Layout, type MapEdge } from '../../src/lib/map-layout.ts';

/** A fixed pseudo-random sequence, so that every run tests the same graph. */
function graph(nodes: number, edges: number, seed = 7) {
  let state = seed;
  const next = (n: number) => (state = (state * 48271) % 2147483647) % n;
  const ids = Array.from({ length: nodes }, (_, i) => `made-up-${i}`);
  const links: MapEdge[] = [];
  while (links.length < edges) {
    const from = ids[next(nodes)]!;
    const to = ids[next(nodes)]!;
    if (from !== to) links.push({ from, to });
  }
  return { ids, links };
}

function overlaps(layout: Layout): string[] {
  const found: string[] = [];
  layout.nodes.forEach((a, i) => {
    for (const b of layout.nodes.slice(i + 1)) {
      if (Math.abs(a.x - b.x) < nodeWidth && Math.abs(a.y - b.y) < nodeHeight) found.push(`${a.id} ${b.id}`);
    }
  });
  return found;
}

/** Line pieces that pass through the inside of any node. */
function crossings(layout: Layout): number {
  let count = 0;
  for (const line of layout.lines) {
    for (let i = 1; i < line.length; i++) {
      const [x1, y1] = line[i - 1]!;
      const [x2, y2] = line[i]!;
      assert.ok(x1 === x2 || y1 === y2, 'lines run straight across or down');
      for (const node of layout.nodes) {
        if (
          Math.max(x1, x2) > node.x + 0.1 && Math.min(x1, x2) < node.x + nodeWidth - 0.1 &&
          Math.max(y1, y2) > node.y + 0.1 && Math.min(y1, y2) < node.y + nodeHeight - 0.1
        ) count++;
      }
    }
  }
  return count;
}

test('80 projects and 150 relations: nothing overlaps, in under 2 seconds', () => {
  for (const seed of [7, 11, 12345]) {
    const { ids, links } = graph(80, 150, seed);
    const start = performance.now();
    const layout = layoutMap(ids, links);
    assert.ok(performance.now() - start < 2000);
    assert.equal(layout.nodes.length, 80);
    assert.equal(layout.lines.length, 150);
    assert.deepEqual(overlaps(layout), []);
    assert.equal(crossings(layout), 0);
    for (const node of layout.nodes) {
      assert.ok(node.x >= 0 && node.x + nodeWidth <= layout.width);
      assert.ok(node.y >= 0 && node.y + nodeHeight <= layout.height);
    }
    for (const [x, y] of layout.lines.flat()) {
      assert.ok(x >= 0 && x <= layout.width && y >= 0 && y <= layout.height);
    }
  }
});

test('the same graph gives the same layout, whatever order it arrives in', () => {
  const { ids, links } = graph(30, 40);
  const first = layoutMap(ids, links);
  assert.deepEqual(layoutMap(ids, links), first);
  const turned = layoutMap([...ids].reverse(), [...links].reverse());
  assert.deepEqual(turned.nodes, first.nodes);
});

test('unconnected nodes sit below the connected ones, under a heading', () => {
  const layout = layoutMap(['a', 'b', 'c', 'd'], [{ from: 'a', to: 'b' }]);
  const apart = layout.nodes.filter((n) => !n.connected);
  assert.deepEqual(apart.map((n) => n.id), ['c', 'd']);
  const lowest = Math.max(...layout.nodes.filter((n) => n.connected).map((n) => n.y + nodeHeight));
  assert.ok(layout.apartY! > lowest);
  assert.ok(apart.every((n) => n.y > layout.apartY!));
});

test('related nodes sit next to each other', () => {
  const layout = layoutMap(['a', 'b', 'c', 'd', 'e'], [{ from: 'a', to: 'e' }, { from: 'b', to: 'd' }]);
  const at = new Map(layout.nodes.map((n) => [n.id, n]));
  for (const [a, b] of [['a', 'e'], ['b', 'd']] as const) {
    const gap = Math.abs(at.get(a)!.x - at.get(b)!.x) + Math.abs(at.get(a)!.y - at.get(b)!.y);
    assert.ok(gap < 2 * nodeWidth, `${a} and ${b}`);
  }
});

test('empty and single node maps have no heading', () => {
  assert.deepEqual(layoutMap([], []).nodes, []);
  assert.equal(layoutMap(['a'], []).apartY, undefined);
});
