// Android install: native prompt when Chrome offers it, short manual hint otherwise.
import { icon3d } from './icons.js';
import { closeLayer, openLayer } from './nav.js';

let deferred = null;
const listeners = new Set();
const changed = () => listeners.forEach((fn) => fn());

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; changed(); });
window.addEventListener('appinstalled', () => { deferred = null; changed(); });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches;
/** Browsers embedded in other apps cannot install. */
export const isInApp = (ua = navigator.userAgent) => /; wv\)|Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|Telegram|MicroMessenger|TikTok|musical_ly/i.test(ua);

export async function install(root) {
  if (deferred) {
    const event = deferred;
    deferred = null;
    event.prompt();
    await event.userChoice.catch(() => {});
    changed();
    return;
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'install';
  dialog.setAttribute('aria-label', 'Instalar app');
  dialog.innerHTML = `<div class="dialog-head"><h2>Instalar no celular</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button></div>
    <div class="share-art" aria-hidden="true">${icon3d('turtle', 'hero-icon')}</div>
    ${isInApp() ? '<p class="tag warn">Você está no navegador de outro app. Abra este link no Chrome para instalar.</p>' : ''}
    <ol class="steps"><li>No Chrome, toque no menu <strong>⋮</strong> no canto superior.</li>
    <li>Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li></ol>
    <p class="small muted">No Samsung Internet: menu ≡, “Adicionar página a”, “Tela inicial”.</p>`;
  root.append(dialog);
  const close = (e) => { e.preventDefault(); closeLayer(); };
  dialog.addEventListener('cancel', close);
  dialog.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(e); });
  dialog.showModal();
  openLayer(() => { dialog.close(); dialog.remove(); });
}

export function onInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
