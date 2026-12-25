import { categoryOf } from '../catalog.js';
import { icon3d } from '../icons.js';
import { esc, safeImg, splitName } from '../util.js';

/** Name as title, with the departure point (if any) on a second line. */
export function nameHtml(place) {
  const { title, sub } = splitName(place.name);
  return `${esc(title)}${sub ? `<small class="dep">${esc(sub)}</small>` : ''}`;
}

export function thumb(place, cls = 'thumb') {
  const c = categoryOf(place);
  const src = safeImg(place.photo?.src);
  return `<span class="${cls}" style="--c1:${c.colors[0]};--c2:${c.colors[1]}" aria-hidden="true">
    ${icon3d(c.icon)}${src ? `<img src="${esc(src)}" alt="" loading="lazy" draggable="false">` : ''}</span>`;
}

/** A broken photo falls back to the gradient underneath. */
export function hideBrokenImages(root) {
  root.querySelectorAll('img').forEach((img) => {
    if (img.complete && !img.naturalWidth) img.remove();
    else img.addEventListener('error', () => img.remove(), { once: true });
  });
}

export const topbar = (title, back = '#/') => `<header class="topbar">
  <a class="icon-btn" href="${back}" data-up aria-label="Voltar">←</a><h1>${esc(title)}</h1></header>`;
