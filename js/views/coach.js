// First-visit guide for the swipe gestures. The "?" button opens it again.
import { icon3d } from '../icons.js';
import { closeLayer, openLayer } from '../nav.js';

const KEY = 'unm.swipeGuide';
export const guideSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* shown again next time */ } };

const row = (cls, arrow, icon, title, text) => `<li class="${cls}"><span class="coach-arrow" aria-hidden="true">${arrow}</span>${icon3d(icon)}
  <div><strong>${title}</strong><p>${text}</p></div></li>`;

export function openGuide(root) {
  if (root.querySelector('dialog.coach')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'coach';
  dialog.setAttribute('aria-labelledby', 'coach-title');
  dialog.innerHTML = `<h2 id="coach-title">Como escolher</h2>
    <div class="coach-demo" aria-hidden="true"><div class="coach-card">${icon3d('praia')}</div></div>
    <ul>
      ${row('yes', '→', 'heart', 'Para a direita: quero ir', 'Entra no roteiro, se couber nos seus dias.')}
      ${row('maybe', '↓', 'thinking', 'Para baixo: talvez', 'Volta no fim da fila para você decidir.')}
      ${row('nope', '←', 'cross', 'Para a esquerda: não quero', 'Fica fora do roteiro.')}
      ${row('love', '↑', 'star', 'Para cima: quero muito', 'Passa na frente dos outros na hora de montar.')}
    </ul>
    <p class="small muted">Toque na foto para ver outras. Os botões embaixo fazem o mesmo que arrastar, e a setinha desfaz. Para mudar uma escolha antiga, toque no coração lá em cima.</p>
    <button type="button" class="btn primary block" data-close>Entendi</button>`;
  root.append(dialog);
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) closeLayer(); });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  dialog.showModal();
  dialog.querySelector('[data-close]').focus({ preventScroll: true });
  openLayer(() => { markSeen(); dialog.close(); dialog.remove(); });
}
