// The theme menu. Base.astro has already applied a saved theme before first paint.
const key = 'porcupedia-theme';
const root = document.documentElement;
const picker = document.querySelector<HTMLElement>('[data-theme-picker]');

if (picker && 'popover' in picker) {
  const sheets: Record<string, string> = JSON.parse(picker.dataset['sheets']!);
  const radios = [...picker.querySelectorAll('input')];
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const known = (name: string | null | undefined) =>
    radios.some((radio) => radio.value === name) ? name! : dark.matches ? 'ink' : 'paper';
  let wanted = known(root.dataset['theme']);
  let picked = false;

  const load = (name: string) =>
    new Promise<boolean>((done) => {
      const url = sheets[name];
      if (!url) return done(true);
      let link = document.querySelector<HTMLLinkElement>(`link[data-sheet="${name}"]`);
      if (link?.sheet) return done(true);
      link?.remove();
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.dataset['sheet'] = name;
      link.href = url;
      link.onload = () => done(true);
      link.onerror = () => {
        link!.remove();
        done(false);
      };
      document.head.append(link);
    });

  const check = (name: string) => {
    for (const radio of radios) radio.checked = radio.value === name;
  };

  // Broadsheet prints pictures as halftone until they have the focus. Those in
  // the infobox and gallery are links; those written in Markdown are not.
  const focusable = (name: string) => {
    for (const picture of document.querySelectorAll('.article-body p:has(> img:only-child)')) {
      if (name === 'broadsheet') picture.setAttribute('tabindex', '0');
      else picture.removeAttribute('tabindex');
    }
  };

  const show = async (name: string, fade: boolean) => {
    wanted = name;
    check(name);
    const loaded = await load(name);
    // Another theme was chosen while this one was on its way.
    if (wanted !== name) return;
    if (!loaded) return check((wanted = known(root.dataset['theme'])));
    const apply = () => {
      root.dataset['theme'] = name;
      focusable(name);
    };
    if (fade && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(apply);
    } else apply();
  };

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      picked = true;
      try {
        localStorage.setItem(key, radio.value);
      } catch {}
      void show(radio.value, true);
    });
  }
  // With no saved choice, follow the system as it changes.
  dark.addEventListener('change', () => {
    if (!picked && !saved()) void show(dark.matches ? 'ink' : 'paper', true);
  });
  // A page brought back by the Back button may predate the latest choice.
  addEventListener('pageshow', (event) => {
    if (event.persisted && saved()) void show(known(saved()), false);
  });

  void show(wanted, false);
}
