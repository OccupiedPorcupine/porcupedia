// Pictures open over the page, and an animation held still can be played. With
// no script a picture is a plain link to its file.
const still = '(prefers-reduced-motion: reduce)';

for (const source of document.querySelectorAll<HTMLSourceElement>(`.media-link source[media="${still}"]`)) {
  const link = source.closest('.media-link')!;
  // Inside a link of the writer's own, the button goes around that one.
  const whole = link.closest('a') ?? link;
  const frame = document.createElement('div');
  const button = document.createElement('button');
  frame.className = 'media-frame';
  button.type = 'button';
  button.className = 'media-play';
  button.title = 'Held still because your device asks for reduced motion';
  button.textContent = '▶ Play GIF';
  button.addEventListener('click', () => {
    const play = source.media === still;
    source.media = play ? 'not all' : still;
    button.textContent = play ? '■ Stop GIF' : '▶ Play GIF';
  });
  whole.replaceWith(frame);
  frame.append(whole, button);
}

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
