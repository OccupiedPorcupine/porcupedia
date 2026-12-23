// The card shown over a link to a page, by mouse or keyboard. Never on touch.
// Kept small: it is the only script an article loads.
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const card = document.createElement('div');
  card.className = 'preview';
  card.id = 'preview';
  card.setAttribute('role', 'tooltip');
  card.setAttribute('data-pagefind-ignore', '');
  let link: Element | null = null;
  let timer = 0;

  const hide = () => {
    link?.removeAttribute('aria-describedby');
    link = null;
    card.remove();
  };
  const show = (next: Element) => {
    const icon = next.querySelector<HTMLElement>('.icon[data-summary]');
    if (!icon) return;
    hide();
    link = next;
    const picture = icon.cloneNode(true) as Element;
    picture.setAttribute('width', '32');
    picture.setAttribute('height', '32');
    const title = document.createElement('strong');
    title.textContent = icon.dataset['title'] ?? '';
    const summary = document.createElement('p');
    summary.textContent = icon.dataset['summary'] ?? '';
    card.replaceChildren(picture, title, summary);
    document.body.append(card);
    next.setAttribute('aria-describedby', card.id);

    // A link that wraps has a box for each line: clear all of them.
    const all = next.getBoundingClientRect();
    const first = next.getClientRects()[0] ?? all;
    const width = document.documentElement.clientWidth;
    const below = all.bottom + card.offsetHeight < innerHeight || all.top < card.offsetHeight;
    card.style.left = `${scrollX + Math.max(8, Math.min(first.left, width - card.offsetWidth - 8))}px`;
    card.style.top = `${scrollY + (below ? all.bottom : all.top - card.offsetHeight)}px`;
  };
  // A short wait both ways: no flicker in passing, and time to reach the card.
  const later = (act: () => void) => {
    clearTimeout(timer);
    timer = window.setTimeout(act, 150);
  };
  const target = (event: Event) => (event.target as Element).closest?.('a[href]') ?? null;

  addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const next = target(event);
    if (card.contains(event.target as Node) || (next && next === link)) clearTimeout(timer);
    else if (next) later(() => show(next));
    else if (link) later(hide);
    else clearTimeout(timer);
  });
  addEventListener('focusin', (event) => {
    const next = target(event);
    clearTimeout(timer);
    if (next?.matches(':focus-visible')) show(next);
    else hide();
  });
  addEventListener('focusout', hide);
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      clearTimeout(timer);
      hide();
    }
  });
}
