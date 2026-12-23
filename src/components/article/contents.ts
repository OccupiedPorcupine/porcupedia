export interface Heading {
  depth: number;
  slug: string;
  text: string;
}

export interface Entry {
  id: string;
  text: string;
  children: Entry[];
}

/** An id for a section the engine adds, kept clear of the body's own headings. */
export function sectionId(wanted: string, headings: Heading[]): string {
  const taken = new Set(headings.map((h) => h.slug));
  let id = wanted;
  for (let n = 2; taken.has(id); n++) id = `${wanted}-${n}`;
  return id;
}

/** Nests `###` headings under the `##` before them, then adds the engine's sections. */
export function contents(headings: Heading[], sections: { id: string; text: string }[] = []): Entry[] {
  const top: Entry[] = [];
  for (const { depth, slug, text } of headings) {
    // Footnotes carry their own hidden heading.
    if ((depth !== 2 && depth !== 3) || slug === 'footnote-label') continue;
    const entry: Entry = { id: slug, text, children: [] };
    const parent = depth === 3 ? top.at(-1) : undefined;
    (parent ? parent.children : top).push(entry);
  }
  return [...top, ...sections.map((s) => ({ ...s, children: [] }))];
}
