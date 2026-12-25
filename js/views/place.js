// Place detail sheet, shared by the swipe card, the itinerary and the map pins.
import { ACCESS, PERIOD, REGION, categoryOf, data } from '../catalog.js';
import { icon3d } from '../icons.js';
import { insightsFor } from '../insights.js';
import { CETESB_URL, gmapsUrl, isBeach, navPoint, reviewsUrl, routeTitle, wazeUrl } from '../links.js';
import { closeLayer, openLayer } from '../nav.js';
import { makeTravel } from '../planner.js';
import { esc, fmtDur, httpsUrl, photosOf, safeUrl, shortDate, splitName } from '../util.js';
import { hideBrokenImages, nameHtml } from './common.js';

const KIND = {
  acesso: ['pin', 'Acesso'], estacionamento: ['car', 'Estacionamento'], estrutura: ['house', 'Estrutura'],
  preco: ['suitcase', 'Preço'], horario: ['clock', 'Horário'], seguranca: ['umbrella', 'Segurança'],
  levar: ['suitcase', 'O que levar'], mar: ['wave', 'Mar'], dica: ['sparkles', 'Dica'],
};
const link = (url, label, cls = '') => `<a ${cls ? `class="${cls}" ` : ''}href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);

export function ratingBadge(place) {
  const rating = place.reviews?.rating;
  return Number.isFinite(rating) ? `<span class="rating">${icon3d('star')}${esc(rating.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</span>` : '';
}

function howToGet(place, trip) {
  const label = navPoint(place) === place ? '' : place.nav.label;
  let drive = '';
  if (trip?.lodging) {
    const { km, min } = makeTravel(data.matrix)(trip.lodging, place);
    drive = `<p class="from-home">${icon3d('car')}<span>Da sua hospedagem: cerca de ${Math.max(1, Math.round(km))} km, ${fmtDur(min)} de carro (estimativa).</span></p>`;
  }
  const source = httpsUrl(place.howToSource);
  return `<section><h3>${esc(routeTitle(place))}</h3>
    ${label ? `<p class="small muted">Destino: ${esc(label)}</p>` : ''}
    <div class="navs">${link(wazeUrl(place), `${icon3d('car')}Abrir no Waze`, 'btn waze')}${link(gmapsUrl(place), `${icon3d('map')}Google Maps`, 'btn secondary')}</div>
    ${drive}
    ${typeof place.howTo === 'string' && place.howTo ? `<p>${esc(place.howTo)}${source ? ` <small>${link(source, 'fonte')}</small>` : ''}</p>` : ''}
    <p class="small muted">Waze e Google Maps precisam de internet.</p></section>`;
}

function beforeYouGo(place, visit) {
  const auto = insightsFor(place, visit);
  const know = (Array.isArray(place.know) ? place.know : []).filter((k) => typeof k?.text === 'string' && k.text);
  if (!auto.length && !know.length && !place.tip && !isBeach(place)) return '';
  return `<section><h3>Antes de ir</h3>
    ${auto.map((i) => `<p class="insight ${i.level}">${icon3d(i.icon)}<span>${esc(i.text)}</span></p>`).join('')}
    ${place.tip ? `<p class="insight info">${icon3d('sparkles')}<span>${esc(place.tip)}</span></p>` : ''}
    ${know.length ? `<ul class="know">${know.map((k) => {
      const [icon, title] = KIND[k.kind] || KIND.dica;
      const source = httpsUrl(k.source);
      return `<li>${icon3d(icon)}<div><strong>${title}</strong><p>${esc(k.text)}</p>${source ? `<small>Fonte: ${link(source, esc(k.sourceName || 'link'))}</small>` : ''}</div></li>`;
    }).join('')}</ul>` : ''}
    ${isBeach(place) ? link(CETESB_URL, `${icon3d('wave')}Qualidade da água (CETESB)`, 'btn ghost block') : ''}
    ${auto.length || know.length || place.tip ? '<p class="small muted">Informações podem mudar, confirme antes.</p>' : ''}</section>`;
}

function whoWent(place) {
  const r = place.reviews;
  const loved = list(r?.loved);
  const watchOut = list(r?.watchOut);
  const rated = Number.isFinite(r?.rating);
  const verdict = typeof r?.verdict === 'string' ? r.verdict : '';
  const sources = (Array.isArray(r?.sources) ? r.sources : []).filter((s) => httpsUrl(s?.url));
  const has = rated || verdict || loved.length || watchOut.length;
  const group = (title, items, cls) => (items.length ? `<div class="opinions ${cls}"><h4>${title}</h4><ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(r?.collectedAt || '') ? `${shortDate(r.collectedAt)}/${r.collectedAt.slice(0, 4)}` : '';
  const sample = Number.isInteger(r?.sampleSize) && r.sampleSize > 0 ? r.sampleSize : 0;
  const label = `Resumo de ${sample ? `${sample.toLocaleString('pt-BR')} ` : ''}${sample === 1 ? 'avaliação pública' : 'avaliações públicas'} do Google${day ? `, ${sample === 1 ? 'coletada' : 'coletadas'} em ${day}` : ''}.`;
  return `<section><h3>Quem já foi</h3>
    ${has ? `${rated ? `<p class="score">${ratingBadge(place)}<span>${Number.isFinite(r.count) ? `${esc(r.count.toLocaleString('pt-BR'))} ${r.count === 1 ? 'avaliação' : 'avaliações'} no Google` : 'nota no Google'}</span></p>` : ''}
    ${verdict ? `<p class="lead-verdict">${esc(verdict)}</p>` : ''}
    ${group('O que elogiam', loved, 'good')}${group('O que reclamam', watchOut, 'bad')}
    <p class="small muted">${esc(label)}
    ${sources.map((s) => link(httpsUrl(s.url), esc(s.name || 'fonte'))).join(' · ')}</p>`
    : '<p class="muted">Ainda não há resumo de avaliações para este lugar.</p>'}
    ${link(reviewsUrl(place), `${icon3d('star')}Ver avaliações no Google`, 'btn ghost block')}</section>`;
}

export function placeHtml(place, { trip = null, visit = null } = {}) {
  const c = categoryOf(place);
  const photos = photosOf(place);
  const { title } = splitName(place.name);
  return `<div class="place-hero" style="--c1:${c.colors[0]};--c2:${c.colors[1]}">${icon3d(c.icon, 'hero-icon')}
      ${photos.length ? `<div class="gallery" tabindex="0" aria-label="Fotos de ${esc(title)}">${photos.map((p, i) => `<figure><img class="photo" src="${esc(p.src)}" alt="Foto ${i + 1} de ${photos.length}: ${esc(title)}"${i ? ' loading="lazy"' : ''}></figure>`).join('')}</div>` : ''}
      ${photos.length > 1 ? `<span class="photo-count" aria-hidden="true">1/${photos.length}</span>` : ''}
      <button type="button" class="icon-btn" data-close aria-label="Fechar detalhes">✕</button></div>
    <div class="place-body">
      <p class="pills solid"><span>${icon3d(c.icon)}${esc(c.label)}</span><span>${esc(REGION[place.region] || '')}</span><span>${icon3d('clock')}${fmtDur(place.durationMin)}</span></p>
      <h2>${nameHtml(place)}</h2>
      ${ratingBadge(place)}
      <p class="dist" data-dist="${esc(place.id)}"></p>
      <p>${esc(place.desc)}</p>
      <p class="small muted">Acesso: ${esc(ACCESS[place.access] || 'não informado')} · Melhor período: ${esc(PERIOD[place.bestPeriod] || 'qualquer horário')}</p>
      ${link(reviewsUrl(place), `${icon3d('mirante')}${photos.length ? 'Mais fotos no Google' : 'Ver fotos no Google'}`, 'btn ghost block')}
      ${howToGet(place, trip)}${beforeYouGo(place, visit)}${whoWent(place)}
      ${photos.map((p, i) => `<p class="small muted credit">Foto${photos.length > 1 ? ` ${i + 1}` : ''}: ${esc(p.author)} · ${esc(p.license)}${safeUrl(p.source) ? ` · ${link(safeUrl(p.source), 'fonte')}` : ''}</p>`).join('')}
    </div>`;
}

/** Opens the sheet inside `root`; the Android back button closes it. */
export function openPlace(root, place, options = {}) {
  if (!place || root.querySelector('dialog.place[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'place';
  dialog.setAttribute('aria-label', place.name);
  dialog.innerHTML = placeHtml(place, options);
  root.append(dialog);
  hideBrokenImages(dialog);
  const gallery = dialog.querySelector('.gallery');
  const counter = dialog.querySelector('.photo-count');
  if (gallery && counter) {
    gallery.addEventListener('scroll', () => {
      counter.textContent = `${Math.round(gallery.scrollLeft / gallery.clientWidth) + 1}/${gallery.children.length}`;
    }, { passive: true });
  }
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) closeLayer(); });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  dialog.showModal();
  dialog.tabIndex = -1;
  dialog.focus(); // no focus ring on the close button when the sheet opens
  dialog.scrollTop = 0;
  openLayer(() => { dialog.close(); dialog.remove(); });
}
