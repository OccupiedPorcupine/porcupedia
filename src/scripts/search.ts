// The search dialog and the search page. Loaded only when search is used.

interface Data {
  url: string;
  excerpt: string;
  meta: { title?: string; kind?: string; summary?: string };
}
type Filters = Record<string, string>;
interface Pagefind {
  init(): Promise<void>;
  filters(): Promise<Record<string, Record<string, number>>>;
  search(query: string | null, options: { filters: Filters }): Promise<{ results: { data(): Promise<Data> }[] }>;
}

let engine: Promise<Pagefind> | undefined;

function load(): Promise<Pagefind> {
  return (engine ??= (async () => {
    // Pagefind does not report a missing index itself.
    const entry = await fetch('/pagefind/pagefind-entry.json');
    if (!entry.ok) throw new Error('No search index');
    const url = '/pagefind/pagefind.js';
    const pagefind = (await import(/* @vite-ignore */ url)) as Pagefind;
    await pagefind.init();
    return pagefind;
  })().catch((error: unknown) => {
    engine = undefined;
    throw error;
  }));
}

export function warm(): void {
  load().catch(() => {});
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replaceAll('-', ' ');

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function result(data: Data): HTMLLIElement {
  const excerpt = element('span', { className: 'search-excerpt' });
  // Pagefind escapes the page text; the only markup it adds is <mark>.
  excerpt.innerHTML = data.excerpt;
  const link = element(
    'a',
    { href: data.url },
    element('span', { className: 'search-title' }, data.meta.title ?? data.url),
    element('span', { className: 'search-kind' }, capitalise(data.meta.kind ?? '')),
    excerpt,
  );
  return element('li', {}, link);
}

function failure(): (Node | string)[] {
  return [
    'Search could not load. Reload the page to try again, or ',
    element('a', { href: '/all/' }, 'browse all pages'),
    '.',
  ];
}

/** Fills a list and announces the count. Only the latest request is shown. */
function results(list: HTMLOListElement, status: HTMLElement, more: HTMLButtonElement | undefined, size: number) {
  let latest = 0;
  return async function show(query: string, filters: Filters = {}): Promise<void> {
    const request = ++latest;
    const text = query.trim();
    const clear = () => {
      list.replaceChildren();
      if (more) more.hidden = true;
    };
    if (!text && Object.keys(filters).length === 0) {
      clear();
      status.textContent = '';
      return;
    }
    try {
      const found = (await (await load()).search(text || null, { filters })).results;
      let shown = 0;
      const next = async () => {
        const data = await Promise.all(found.slice(shown, shown + size).map((r) => r.data()));
        if (request !== latest) return;
        const items = data.map(result);
        if (shown === 0) list.replaceChildren(...items);
        else list.append(...items);
        shown += items.length;
        if (more) more.hidden = shown >= found.length;
        return items[0];
      };
      await next();
      if (request !== latest) return;
      if (found.length === 0) {
        clear();
        status.textContent = text ? `No results for “${text}”.` : 'No pages match these filters.';
      } else {
        status.textContent = found.length === 1 ? '1 result' : `${found.length} results`;
      }
      if (more) more.onclick = () => void next().then((first) => first?.querySelector('a')?.focus());
    } catch {
      if (request !== latest) return;
      clear();
      status.replaceChildren(...failure());
    }
  };
}

/** Arrow keys move between the field and the results. */
function arrows(area: HTMLElement, input: HTMLInputElement, list: HTMLOListElement): void {
  area.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const stops: HTMLElement[] = [input, ...list.querySelectorAll('a')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    stops[(at + step + stops.length) % stops.length]!.focus();
  });
}

let dialog: { node: HTMLDialogElement; input: HTMLInputElement; run(): void } | undefined;

function createDialog() {
  const input = element('input', {
    type: 'search',
    autocomplete: 'off',
    spellcheck: false,
    placeholder: 'Search',
    ariaLabel: 'Search the wiki',
  });
  const close = element('button', { type: 'button' }, 'Close');
  const status = element('p', { className: 'search-status', role: 'status' });
  const list = element('ol', { className: 'search-results', ariaLabel: 'Search results' });
  const all = element('a', { className: 'search-all' }, 'All results and filters');
  const node = element(
    'dialog',
    { className: 'search-dialog', ariaLabel: 'Search' },
    element('div', { className: 'search-bar' }, input, close),
    status,
    list,
    all,
  );
  document.body.append(node);

  const show = results(list, status, undefined, 8);
  let pending = Promise.resolve();
  const run = () => {
    all.href = `/search/?q=${encodeURIComponent(input.value.trim())}`;
    pending = show(input.value);
  };

  input.addEventListener('input', run);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    // The first result of what was typed, not of an earlier keystroke.
    void pending.then(() => list.querySelector('a')?.click());
  });
  node.addEventListener('keydown', (event) => {
    // A search field would otherwise use the first Escape to clear itself.
    if (event.key !== 'Escape') return;
    event.preventDefault();
    node.close();
  });
  arrows(node, input, list);
  close.addEventListener('click', () => node.close());
  node.addEventListener('click', (event) => {
    if (event.target === node) node.close();
  });
  return { node, input, run };
}

export function openDialog(from: HTMLInputElement): void {
  dialog ??= createDialog();
  if (dialog.node.open) return;
  if (from.value) dialog.input.value = from.value;
  from.value = '';
  dialog.node.showModal();
  dialog.input.select();
  warm();
  dialog.run();
}

export function mountPage(form: HTMLFormElement): void {
  const input = form.querySelector('input')!;
  const selects = [...form.querySelectorAll('select')];
  const status = document.querySelector<HTMLElement>('.search-page .search-status')!;
  const list = document.querySelector<HTMLOListElement>('.search-page .search-results')!;
  const more = document.querySelector<HTMLButtonElement>('.search-page .search-more')!;
  const show = results(list, status, more, 20);
  const params = new URLSearchParams(location.search);
  input.value = params.get('q') ?? '';

  const run = () => {
    const filters: Filters = {};
    for (const select of selects) if (select.value) filters[select.name] = select.value;
    const query = new URLSearchParams(filters);
    if (input.value.trim()) query.set('q', input.value.trim());
    history.replaceState(null, '', query.size ? `?${query}` : location.pathname);
    void show(input.value, filters);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run();
  });
  form.addEventListener('input', run);
  arrows(form.parentElement!, input, list);

  load()
    .then(async (pagefind) => {
      const available = await pagefind.filters();
      for (const select of selects) {
        for (const value of Object.keys(available[select.name] ?? {}).sort()) {
          select.add(new Option(capitalise(value), value));
        }
        const wanted = params.get(select.name);
        if (wanted && available[select.name]?.[wanted] !== undefined) select.value = wanted;
      }
      run();
    })
    .catch(() => status.replaceChildren(...failure()));
}
