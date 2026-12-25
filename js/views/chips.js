import { FILTERS } from '../filters.js';
import { icon3d } from '../icons.js';
import { esc } from '../util.js';

const ALL = { id: 'tudo', label: 'Tudo', icon: 'sparkles' };

export const chipsHtml = () => `<div class="filters" role="group" aria-label="O que você quer ver">${[ALL, ...FILTERS].map((f) => `
  <button type="button" class="filter" data-filter="${f.id}" aria-pressed="false">${icon3d(f.icon)}<span>${esc(f.label)}</span><b></b></button>`).join('')}</div>`;

/** Updates state and counts in place, so focus and scroll position survive. */
export function paintChips(root, selected, counts, unit) {
  root.querySelectorAll('[data-filter]').forEach((button) => {
    const id = button.dataset.filter;
    const on = id === 'tudo' ? !selected.length : selected.includes(id);
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('b').textContent = String(counts[id]);
    button.setAttribute('aria-label', `${button.querySelector('span').textContent}, ${counts[id]} ${unit}`);
  });
}
