// Choosing and grouping for the main page and listings, with no dependency on
// Astro so that it can be tested.

/** Whole days since 1970, UTC. The build date picks what rotates. */
export const dayNumber = (date: Date): number => Math.floor(date.getTime() / 86_400_000);

/** One entry that changes by day, or nothing from an empty list. */
export const ofTheDay = <T>(list: readonly T[], day: number): T | undefined =>
  list.length > 0 ? list[day % list.length] : undefined;

/** Up to `count` entries, a different run of them each day. */
export function rotation<T>(list: readonly T[], day: number, count: number): T[] {
  const take = Math.min(count, list.length);
  return Array.from({ length: take }, (_, i) => list[(day * take + i) % list.length]!);
}

interface Dated {
  data: { title: string; started?: string | undefined; updated?: string | undefined };
}

export const lastChange = (page: Dated): string | undefined => page.data.updated ?? page.data.started;

/** The most recently changed first; pages with no date are left out. */
export const recent = <T extends Dated>(list: readonly T[], count: number): T[] =>
  list
    .filter((page) => lastChange(page))
    .sort(
      (a, b) =>
        lastChange(b)!.localeCompare(lastChange(a)!) || a.data.title.localeCompare(b.data.title, 'en'),
    )
    .slice(0, count);

/** Groups in the order of `keys`, without the empty ones. */
export const groupBy = <K extends string, T>(
  keys: readonly K[],
  list: readonly T[],
  keyOf: (entry: T) => K,
): { key: K; entries: T[] }[] =>
  keys
    .map((key) => ({ key, entries: list.filter((entry) => keyOf(entry) === key) }))
    .filter((group) => group.entries.length > 0);

/** "A" to "Z", or "#" for anything else. Accents are ignored. */
export function letterOf(title: string): string {
  const first = title.normalize('NFD').charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

/** "#" first, then A to Z; entries keep the order they came in. */
export function byLetter<T extends { data: { title: string } }>(
  list: readonly T[],
): { letter: string; id: string; entries: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const entry of list) {
    const letter = letterOf(entry.data.title);
    groups.set(letter, [...(groups.get(letter) ?? []), entry]);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
    .map(([letter, entries]) => ({
      letter,
      id: letter === '#' ? 'letter-other' : `letter-${letter.toLowerCase()}`,
      entries,
    }));
}

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/** "a", "a and b", "a, b and c". */
export const sentenceList = (parts: string[]): string =>
  parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
