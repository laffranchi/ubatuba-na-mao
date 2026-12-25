// "Minhas escolhas": every place already judged, with a way to change or undo each one.
import { icon3d } from '../icons.js';
import { closeLayer, openLayer } from '../nav.js';
import { setVerdict } from '../picks.js';
import { persist } from '../store.js';
import { esc, shortName } from '../util.js';
import { hideBrokenImages, nameHtml, thumb } from './common.js';
import { openFamily } from './family.js';

const GROUPS = [['super', 'star', 'Quero muito'], ['like', 'heart', 'Quero ir'], ['maybe', 'thinking', 'Talvez'], ['dislike', 'cross', 'Não quero']];

export function openPicks(root, trip, places, onChange) {
  if (root.querySelector('dialog.picks')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'picks';
  dialog.setAttribute('aria-labelledby', 'picks-title');
  const paint = () => {
    const groups = GROUPS.map(([verdict, icon, title]) => [verdict, icon, title, places.filter((p) => trip.swipes[p.id] === verdict)]).filter((g) => g[3].length);
    dialog.innerHTML = `<div class="dialog-head"><h2 id="picks-title">Minhas escolhas</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button></div>
      ${groups.length ? '<p class="small muted">Toque em outro símbolo para mudar. A setinha devolve o lugar para a pilha.</p>' : '<p class="muted">Você ainda não escolheu nenhum lugar.</p>'}
      ${groups.length ? `<button type="button" class="btn ghost block" data-send-list>${icon3d('familia-grupo')}Enviar para a família</button>` : ''}
      ${groups.map(([verdict, icon, title, list]) => `<h3>${icon3d(icon)}${title} (${list.length})</h3><ul>${list.map((p) => `<li>${thumb(p)}<div><strong>${nameHtml(p)}</strong>
        <div class="verdicts" role="group" aria-label="${esc(shortName(p.name))}">${GROUPS.map(([v, i, t]) => `<button type="button" data-id="${esc(p.id)}" data-set="${v}" aria-pressed="${v === verdict}" aria-label="${t}">${icon3d(i)}</button>`).join('')}
        <button type="button" data-id="${esc(p.id)}" data-set="" aria-label="Devolver para a pilha">↩</button></div></div></li>`).join('')}</ul>`).join('')}
      ${groups.length ? '<p class="small muted">Se o roteiro já estiver pronto, toque em Refazer roteiro para valer.</p>' : ''}`;
    hideBrokenImages(dialog);
  };
  paint();
  root.append(dialog);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) { closeLayer(); return; }
    if (e.target.closest('[data-send-list]')) { openFamily(root, trip, () => onChange('')); return; }
    const button = e.target.closest('[data-set]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const top = dialog.scrollTop;
    setVerdict(trip, button.dataset.id, button.dataset.set || null);
    persist();
    onChange(button.dataset.id);
    paint();
    dialog.scrollTop = top;
    dialog.focus();
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  dialog.showModal();
  dialog.tabIndex = -1;
  dialog.focus();
  openLayer(() => { dialog.close(); dialog.remove(); });
}
