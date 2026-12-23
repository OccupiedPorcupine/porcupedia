import { relationLabels } from '../../lib/graph.ts';
import { relations, type Relation } from '../../lib/schema.ts';

/** A relation, or an item used by a project. */
export type LineKind = Relation | 'built-with';

export const lineKinds: LineKind[] = [...relations, 'built-with'];

export const lineLabel = (kind: LineKind): string =>
  kind === 'built-with' ? 'Built with' : relationLabels[kind][0];

/** Both ends read the same, so no arrow is drawn. */
export const symmetric = (kind: LineKind): boolean => kind === 'related-to' || kind === 'shares-code-with';
