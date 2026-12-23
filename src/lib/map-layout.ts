// Where everything on the map goes, worked out at build time with no dependency.
// Nodes sit in the cells of a grid and lines run along the gaps between cells,
// each in its own lane, so that no line can cross a node and no node can cover
// another.

export interface MapEdge {
  from: string;
  to: string;
}

export interface PlacedNode {
  id: string;
  x: number;
  y: number;
  connected: boolean;
}

export interface Layout {
  width: number;
  height: number;
  /** In reading order: connected nodes first, then row by row, left to right. */
  nodes: PlacedNode[];
  /** One for each input edge, in input order: the corners of its line. */
  lines: [number, number][][];
  /** Baseline of the heading above the unconnected nodes, when there are any
   *  below connected ones. */
  apartY?: number;
}

export const nodeWidth = 132;
export const nodeHeight = 84;
const gapX = 36;
const gapY = 36;
const lane = 9;
const margin = 8;
const headingHeight = 28;

interface Cell {
  col: number;
  row: number;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const key = (col: number, row: number): string => `${col},${row}`;
// Cells are wider than they are tall.
const distance = (a: Cell, b: Cell): number => Math.abs(a.col - b.col) * 1.3 + Math.abs(a.row - b.row);

/** Connected groups, the largest first. */
function components(ids: string[], neighbours: Map<string, Set<string>>): string[][] {
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const start of ids) {
    if (seen.has(start)) continue;
    seen.add(start);
    const group = [start];
    for (let i = 0; i < group.length; i++) {
      for (const next of neighbours.get(group[i]!)!) {
        if (!seen.has(next)) {
          seen.add(next);
          group.push(next);
        }
      }
    }
    groups.push(group.sort(compare));
  }
  return groups.sort((a, b) => b.length - a.length || compare(a[0]!, b[0]!));
}

/** Places one group near its neighbours, at most `columns` wide, from 0,0. */
function placeGroup(group: string[], neighbours: Map<string, Set<string>>, columns: number): Map<string, Cell> {
  const cells = new Map<string, Cell>();
  const taken = new Set<string>();
  const degree = (id: string): number => neighbours.get(id)!.size;
  const waiting = new Set(group);
  let rows = 1;

  while (waiting.size > 0) {
    // Next is the node with most neighbours already down, then most in all.
    let next = '';
    let best = [-1, -1];
    for (const id of group) {
      if (!waiting.has(id)) continue;
      const down = [...neighbours.get(id)!].filter((n) => cells.has(n)).length;
      if (down > best[0]! || (down === best[0] && degree(id) > best[1]!)) {
        next = id;
        best = [down, degree(id)];
      }
    }
    const near = [...neighbours.get(next)!].flatMap((n) => cells.get(n) ?? []);
    const middle = { col: (columns - 1) / 2, row: 0 };
    let choice: Cell = { col: 0, row: 0 };
    let cost = Infinity;
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col < columns; col++) {
        if (taken.has(key(col, row))) continue;
        const here = { col, row };
        const total =
          near.reduce((sum, other) => sum + distance(here, other), 0) + distance(here, middle) * 0.1;
        if (total < cost) {
          cost = total;
          choice = here;
        }
      }
    }
    cells.set(next, choice);
    taken.add(key(choice.col, choice.row));
    waiting.delete(next);
    rows = Math.max(rows, choice.row + 1);
  }

  const left = Math.min(...[...cells.values()].map((c) => c.col));
  for (const cell of cells.values()) cell.col -= left;
  return cells;
}

/** Gives every node a cell; returns the first row of the unconnected area. */
function placeAll(ids: string[], edges: MapEdge[]) {
  const neighbours = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const { from, to } of edges) {
    neighbours.get(from)!.add(to);
    neighbours.get(to)!.add(from);
  }
  const columns = Math.max(5, Math.ceil(Math.sqrt(ids.length * 1.5)));
  const cells = new Map<string, Cell>();

  // Groups go side by side along a shelf while they fit, then start a new one.
  let shelfRow = 0;
  let shelfCol = 0;
  let shelfHeight = 0;
  for (const group of components(ids.filter((id) => neighbours.get(id)!.size > 0), neighbours)) {
    const width = Math.min(columns, Math.max(2, Math.ceil(Math.sqrt(group.length * 1.5))));
    const placed = placeGroup(group, neighbours, width);
    const used = 1 + Math.max(...[...placed.values()].map((c) => c.col));
    const tall = 1 + Math.max(...[...placed.values()].map((c) => c.row));
    if (shelfCol > 0 && shelfCol + used > columns) {
      shelfRow += shelfHeight;
      shelfCol = 0;
      shelfHeight = 0;
    }
    for (const [id, c] of placed) cells.set(id, { col: c.col + shelfCol, row: c.row + shelfRow });
    shelfCol += used;
    shelfHeight = Math.max(shelfHeight, tall);
  }

  const apartRow = shelfRow + shelfHeight;
  ids
    .filter((id) => neighbours.get(id)!.size === 0)
    .forEach((id, i) => cells.set(id, { col: i % columns, row: apartRow + Math.floor(i / columns) }));
  return { cells, apartRow, connected: (id: string) => neighbours.get(id)!.size > 0 };
}

// --- Routing --------------------------------------------------------------

type Side = 'top' | 'bottom';

interface Port {
  side: Side;
  /** Position along the box, 0 to 1, set once all ports on a side are known. */
  at: number;
}

/** A straight run along a gap, waiting for a lane. `lo` and `hi` are in grid units. */
interface Run {
  lo: number;
  hi: number;
  lane: number;
}

interface Route {
  from: Cell;
  to: Cell;
  out: Port;
  into: Port;
  /** Horizontal gap numbers: gap n is above row n. */
  first: number;
  last: number;
  /** Vertical gap number (gap n is left of column n) when the line must change rows. */
  down?: number;
  runs: { a?: Run; b?: Run; v?: Run };
}

function route(from: Cell, to: Cell): Route {
  const out: Port = { side: 'bottom', at: 0 };
  const into: Port = { side: 'bottom', at: 0 };
  const rows = to.row - from.row;
  let first = from.row + 1;
  let last = first;
  if (rows > 0) {
    into.side = 'top';
    last = to.row;
  } else if (rows < 0) {
    out.side = 'top';
    first = from.row;
    last = to.row + 1;
  }
  const result: Route = { from, to, out, into, first, last, runs: {} };
  if (first !== last) result.down = to.col >= from.col ? from.col + 1 : from.col;
  return result;
}

/** Spreads the lines that meet one side of a box along it, ordered to cross less. */
function spreadPorts(routes: Route[]): void {
  const sides = new Map<string, { port: Port; toward: number }[]>();
  const add = (cell: Cell, port: Port, toward: number): void => {
    const name = `${key(cell.col, cell.row)},${port.side}`;
    sides.set(name, [...(sides.get(name) ?? []), { port, toward }]);
  };
  for (const r of routes) {
    add(r.from, r.out, r.to.col);
    add(r.to, r.into, r.from.col);
  }
  for (const list of sides.values()) {
    list.sort((a, b) => a.toward - b.toward);
    // Top and bottom are nudged apart, so that stubs in one gap do not line up.
    list.forEach(({ port }, i) => {
      port.at = (i + 1) / (list.length + 1) + (port.side === 'top' ? -0.015 : 0.015);
    });
  }
}

/** Runs that overlap get different lanes; returns the number of lanes used. */
function assignLanes(runs: Run[]): number {
  const ends: number[] = [];
  for (const run of [...runs].sort((a, b) => a.lo - b.lo || a.hi - b.hi)) {
    let free = ends.findIndex((end) => end < run.lo - 0.02);
    if (free === -1) free = ends.length;
    ends[free] = run.hi;
    run.lane = free;
  }
  return ends.length;
}

export function layoutMap(nodeIds: string[], edges: MapEdge[]): Layout {
  const ids = [...new Set(nodeIds)].sort(compare);
  const { cells, apartRow, connected } = placeAll(ids, edges);
  const columns = Math.max(0, ...[...cells.values()].map((c) => c.col + 1));
  const rows = Math.max(0, ...[...cells.values()].map((c) => c.row + 1));

  // Lanes are handed out in a fixed order, whatever order the edges came in.
  const order = edges.map((_, i) => i).sort((i, j) => {
    const a = edges[i]!;
    const b = edges[j]!;
    return compare(a.from, b.from) || compare(a.to, b.to) || i - j;
  });
  const routes = edges.map((e) => route(cells.get(e.from)!, cells.get(e.to)!));
  const sorted = order.map((i) => routes[i]!);
  spreadPorts(sorted);

  // In grid units a box covers col to col + 0.8, and vertical gap n is at n - 0.1.
  const across: Run[][] = Array.from({ length: rows + 1 }, () => []);
  const upright: Run[][] = Array.from({ length: columns + 1 }, () => []);
  const run = (list: Run[], a: number, b: number): Run => {
    const made = { lo: Math.min(a, b), hi: Math.max(a, b), lane: 0 };
    list.push(made);
    return made;
  };
  for (const r of sorted) {
    const start = r.from.col + 0.8 * r.out.at;
    const end = r.to.col + 0.8 * r.into.at;
    if (r.down === undefined) {
      r.runs.a = run(across[r.first]!, start, end);
    } else {
      r.runs.a = run(across[r.first]!, start, r.down - 0.1);
      r.runs.v = run(upright[r.down]!, r.first, r.last);
      r.runs.b = run(across[r.last]!, r.down - 0.1, end);
    }
  }

  const apart = apartRow > 0 && apartRow < rows ? apartRow : undefined;
  const size = (lanes: number, smallest: number): number => Math.max(smallest, (lanes + 1) * lane);

  const gapLeft: number[] = [];
  const colX: number[] = [];
  let x = 0;
  for (let c = 0; c <= columns; c++) {
    const lanes = assignLanes(upright[c]!);
    gapLeft[c] = x;
    x += size(lanes, c === 0 || c === columns ? margin : gapX);
    if (c < columns) {
      colX[c] = x;
      x += nodeWidth;
    }
  }

  const gapTop: number[] = [];
  const rowY: number[] = [];
  let apartY: number | undefined;
  let y = 0;
  for (let r = 0; r <= rows; r++) {
    const lanes = assignLanes(across[r]!);
    gapTop[r] = y;
    y += size(lanes, r === 0 || r === rows ? margin : gapY);
    if (r === apart) {
      y += headingHeight;
      apartY = y - 10;
    }
    if (r < rows) {
      rowY[r] = y;
      y += nodeHeight;
    }
  }

  const round = (n: number): number => Math.round(n * 10) / 10;
  const lines = routes.map((r): [number, number][] => {
    const start = colX[r.from.col]! + nodeWidth * r.out.at;
    const end = colX[r.to.col]! + nodeWidth * r.into.at;
    const edgeY = (cell: Cell, side: Side): number => rowY[cell.row]! + (side === 'top' ? 0 : nodeHeight);
    const laneY = (gap: number, on: Run): number => gapTop[gap]! + (on.lane + 1) * lane;
    const points: [number, number][] = [[start, edgeY(r.from, r.out.side)], [start, laneY(r.first, r.runs.a!)]];
    if (r.down !== undefined) {
      const at = gapLeft[r.down]! + (r.runs.v!.lane + 1) * lane;
      points.push([at, laneY(r.first, r.runs.a!)], [at, laneY(r.last, r.runs.b!)]);
    }
    const lastY = laneY(r.last, r.down === undefined ? r.runs.a! : r.runs.b!);
    points.push([end, lastY], [end, edgeY(r.to, r.into.side)]);
    return points.map(([px, py]) => [round(px), round(py)]);
  });

  const nodes = ids
    .map((id): PlacedNode => {
      const cell = cells.get(id)!;
      return { id, x: colX[cell.col]!, y: rowY[cell.row]!, connected: connected(id) };
    })
    .sort((a, b) => Number(b.connected) - Number(a.connected) || a.y - b.y || a.x - b.x);

  return { width: x, height: y, nodes, lines, ...(apartY === undefined ? {} : { apartY }) };
}
