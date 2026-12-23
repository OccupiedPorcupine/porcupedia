// Finishes the HTML that Markdown produced: anchors on headings, and scrolling
// regions that a keyboard can reach. Works on the string so that pages need no
// script.
const heading = /<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g;

const plain = (html: string): string => html.replace(/<[^>]*>/g, '').replaceAll('"', '&quot;').trim();

export function enhance(html: string): string {
  let tables = 0;
  let blocks = 0;
  return html
    .replace(
      heading,
      (_, level: string, id: string, inner: string) =>
        `<h${level} id="${id}">${inner}<a class="anchor" href="#${id}" aria-label="Link to section: ${plain(inner)}" data-pagefind-ignore>#</a></h${level}>`,
    )
    .replace(/<table(?=[\s>])/g, () => `<div class="table-scroll" tabindex="0" role="region" aria-label="Table ${++tables}"><table`)
    .replaceAll('</table>', '</table></div>')
    .replace(/<pre(?=[\s>])/g, () => `<pre tabindex="0" role="region" aria-label="Code ${++blocks}"`);
}

/** Splits off the opening paragraph, if the body starts with one. */
export function splitLead(html: string): [lead: string, rest: string] {
  const lead = /^\s*<p>[\s\S]*?<\/p>/.exec(html)?.[0] ?? '';
  return [lead, html.slice(lead.length)];
}
