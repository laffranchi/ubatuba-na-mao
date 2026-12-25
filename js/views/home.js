import { data, WHO } from '../catalog.js';
import { WHO_ICON, icon3d } from '../icons.js';
import { hideBrokenImages, nameHtml, thumb } from './common.js';
import { install, isInApp, isStandalone, onInstallChange } from '../install.js';
import { loadTrips, removeTrip } from '../store.js';
import { appUrl, copyLink, sendLink } from './share.js';
import { esc, plural, safeImg, shortDate } from '../util.js';

export function renderHome(root) {
  const trips = loadTrips();
  const withPhoto = data.places.filter((p) => p.photo);
  const pick = (ids) => ids.map((id) => data.byId.get(id)).filter((p) => p?.photo);
  const chosen = pick(['ilha-prumirim', 'ilha-couves', 'felix', 'bonete', 'cachoeira-escada', 'tamar', 'itamambuca', 'camburi']);
  const showcase = chosen.length >= 4 ? chosen : withPhoto.slice(0, 8);
  const hero = safeImg((data.byId.get('sununga')?.photo || withPhoto[0]?.photo)?.src);
  root.innerHTML = `
    <div class="home">
      <header class="hero">
        ${hero ? `<img class="hero-photo" src="${esc(hero)}" alt="">` : ''}
        <div class="floats" aria-hidden="true">${icon3d('sun', 'f1')}${icon3d('praia', 'f2')}${icon3d('passeio', 'f3')}${icon3d('turtle', 'f4')}</div>
        <p class="eyebrow">Litoral norte de SP</p>
        <h1>Ubatuba<br>na Mão</h1>
        <p class="lead">Deslize, escolha o que combina com você e receba o roteiro dia a dia.</p>
      </header>
      <main class="page">
        <a class="btn primary big block cta" href="#/new">${icon3d('compass')}Criar viagem</a>
        ${!isStandalone() && isInApp() ? `<div class="card warn-card inapp"><strong>Abra no Chrome para instalar</strong><p class="small">Toque no menu deste app e escolha “Abrir no navegador”, ou copie o link.</p><button type="button" class="btn ghost small-btn" data-copy-app>Copiar link</button></div>` : ''}
        <div class="app-actions">
          ${isStandalone() ? '' : `<button type="button" class="btn secondary" data-install>${icon3d('house')}Instalar app</button>`}
          <button type="button" class="btn ghost" data-share-app>${icon3d('heart')}Compartilhar app</button>
        </div>
        ${trips.length ? `<h2>Suas viagens</h2><ul class="trips">${trips.map((t) => `
          <li class="card trip-card">
            ${icon3d(WHO_ICON[t.who] || 'suitcase', 'trip-icon')}
            <a href="#/trip/${esc(t.id)}">
              <strong>${esc(shortDate(t.dates[0]))} a ${esc(shortDate(t.dates.at(-1)))}</strong>
              <span>${plural(t.dates.length, 'dia', 'dias')} · ${esc(WHO[t.who] || '')}${t.plan ? ' · roteiro pronto' : ''}</span>
            </a>
            <button class="icon-btn" data-delete="${esc(t.id)}" aria-label="Excluir viagem de ${esc(shortDate(t.dates[0]))}">✕</button>
          </li>`).join('')}</ul>` : ''}
        ${showcase.length ? `<h2>Um gostinho de Ubatuba</h2>
          <ul class="showcase">${showcase.map((p) => `<li>${thumb(p, 'shot')}<span>${nameHtml(p)}</span></li>`).join('')}</ul>` : ''}
        <h2>Como funciona</h2>
        <ol class="how">
          <li>${icon3d('calendar')}<span><strong>Diga quando</strong>Datas, horários e com quem.</span></li>
          <li>${icon3d('heart')}<span><strong>Deslize</strong>Curta o que você quer ver.</span></li>
          <li>${icon3d('map')}<span><strong>Pronto</strong>Roteiro com mapa, clima e almoço.</span></li>
        </ol>
        <p class="footer-link"><a href="#/credits">Créditos das fotos e dos dados</a> · ${data.places.length} lugares</p>
      </main>
    </div>`;
  hideBrokenImages(root);
  root.querySelector('[data-install]')?.addEventListener('click', () => install(root));
  root.querySelector('[data-share-app]').addEventListener('click', () => sendLink(appUrl(), 'Ubatuba na Mão', 'Monte seu roteiro em Ubatuba:'));
  root.querySelector('[data-copy-app]')?.addEventListener('click', () => copyLink(appUrl()));
  const stop = onInstallChange(() => { if (isStandalone()) root.querySelector('[data-install]')?.remove(); });
  root.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => {
    if (!confirm('Excluir esta viagem? Não dá para desfazer.')) return;
    removeTrip(b.dataset.delete);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }));
  return stop;
}
