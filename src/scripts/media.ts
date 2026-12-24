// A picture opens over the page. With no script it is a plain link to its file.
addEventListener('click', (event) => {
  const { button, ctrlKey, metaKey, shiftKey, altKey } = event;
  // A click meant to open the file in a new tab is left alone.
  if (button || ctrlKey || metaKey || shiftKey || altKey) return;
  const link = (event.target as Element).closest<HTMLAnchorElement>('a.media-link');
  if (!link) return;
  event.preventDefault();
  const dialog = document.createElement('dialog');
  const close = document.createElement('button');
  const picture = document.createElement('img');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Picture');
  close.type = 'button';
  close.textContent = '✕ Close';
  picture.src = link.href;
  picture.alt = link.querySelector('img')?.alt ?? '';
  dialog.append(close, picture);
  dialog.addEventListener('click', (e) => e.target !== picture && dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
});
