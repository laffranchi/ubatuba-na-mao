// Share dialog for a trip and the preview shown to whoever opens the link.
import { WHO, data } from '../catalog.js';
import { WHO_ICON, haptic, icon3d } from '../icons.js';
import { closeLayer, goReplace, openLayer } from '../nav.js';
import { decodeTrip, encodeTrip } from '../share.js';
import { addTrip } from '../store.js';
import { esc, longDate, plural, shortDate, shortName } from '../util.js';
import { topbar } from './common.js';
import { toast } from '../toast.js';

export const appUrl = () => new URL('./', document.baseURI).href.split('#')[0];

export async function sendLink(url, title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  await copyLink(url);
}

export async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiado.');
  } catch {
    prompt('Copie o link:', url);
  }
}

export function openShare(root, trip) {
  const dialog = document.createElement('dialog');
  dialog.className = 'share';
  dialog.setAttribute('aria-label', 'Compartilhar roteiro');
  dialog.innerHTML = `<div class="dialog-head"><h2>Compartilhar roteiro</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button></div>
    <div class="share-art" aria-hidden="true">${icon3d('suitcase', 'hero-icon')}${icon3d('sparkles')}${icon3d('heart')}</div>
    <p>Quem abrir o link vê uma prévia e salva uma cópia. Nada passa por servidor: o roteiro vai dentro do próprio link.</p>
    ${trip.lodging ? '<label class="check"><input type="checkbox" id="with-lodging"><span>Incluir a localização da minha hospedagem</span></label>' : ''}
    <input type="text" readonly aria-label="Link do roteiro" id="share-link">
    <button type="button" class="btn primary block" data-send>${icon3d('sparkles')}Enviar</button>
    <button type="button" class="btn ghost block" data-copy>Copiar link</button>`;
  root.append(dialog);
  const field = dialog.querySelector('#share-link');
  let url = '';
  const refresh = async () => {
    const includeLodging = Boolean(dialog.querySelector('#with-lodging')?.checked);
    url = `${appUrl()}#/s/${await encodeTrip(trip, { includeLodging })}`;
    field.value = url;
  };
  refresh();
  dialog.addEventListener('change', refresh);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  dialog.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeLayer();
    else if (e.target.closest('[data-send]') && url) sendLink(url, 'Roteiro em Ubatuba', 'Olha o roteiro que montei para Ubatuba:');
    else if (e.target.closest('[data-copy]') && url) copyLink(url);
  });
  dialog.showModal();
  openLayer(() => { dialog.close(); dialog.remove(); });
}

export function renderShared(root, payload) {
  let alive = true;
  root.innerHTML = `${topbar('Roteiro recebido')}<main class="page"><p>Abrindo o link…</p></main>`;
  const main = root.querySelector('main');
  decodeTrip(payload, new Set(data.byId.keys())).then(({ trip, dropped }) => {
    if (!alive) return;
    const names = (ids) => ids.map((id) => shortName(data.byId.get(id).name));
    const picked = Object.entries(trip.swipes).filter(([, v]) => v !== 'dislike').map(([id]) => id);
    main.innerHTML = `
      <div class="card shared-head">${icon3d(WHO_ICON[trip.who] || 'suitcase', 'hero-icon')}
        <h2>Ubatuba, ${esc(shortDate(trip.dates[0]))} a ${esc(shortDate(trip.dates.at(-1)))}</h2>
        <p class="muted">${plural(trip.dates.length, 'dia', 'dias')} · ${esc(WHO[trip.who])} · ${esc(trip.dayStart)}–${esc(trip.dayEnd)}${trip.lodging ? ' · com hospedagem marcada' : ''}</p></div>
      ${trip.plan ? trip.plan.days.map((ids, i) => `<div class="card"><h3>Dia ${i + 1} · ${esc(longDate(trip.dates[i]))}</h3>
          <p>${ids.length ? esc(names(ids).join(' · ')) : 'Dia livre'}</p></div>`).join('')
        : `<div class="card"><h3>Lugares escolhidos</h3><p>${picked.length ? esc(names(picked).join(' · ')) : 'Nenhum ainda.'}</p></div>`}
      ${dropped ? `<p class="tag warn">${plural(dropped, 'lugar do link não existe mais no catálogo e foi ignorado', 'lugares do link não existem mais no catálogo e foram ignorados')}.</p>` : ''}
      <button type="button" class="btn primary big block" data-save>Salvar na minha lista</button>
      <a class="btn ghost block" href="#/" data-up>Agora não</a>`;
    main.querySelector('[data-save]').addEventListener('click', () => {
      // Always a new id: an existing trip is never overwritten.
      const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      if (!addTrip({ id, ...trip })) alert('Não foi possível salvar neste navegador. A viagem vale só enquanto a página estiver aberta.');
      haptic(25);
      goReplace(`#/trip/${id}`);
    });
  }).catch((e) => {
    if (!alive) return;
    console.warn('shared link', e);
    main.innerHTML = `<div class="card empty">${icon3d('compass', 'hero-icon')}<h2>Não deu para abrir</h2>
      <p>${esc(e.name === 'Error' && e.message ? e.message : 'Link inválido.')}</p><a class="btn primary" href="#/" data-up>Ir para o início</a></div>`;
  });
  return () => { alive = false; };
}
