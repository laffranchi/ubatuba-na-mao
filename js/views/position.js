// "Minha posição" on the trip map: button, blue dot, messages and distances.
/* global L */
import { icon3d } from '../icons.js';
import { UBATUBA, WEAK_M, awayText, createTracker, focusStop, inUbatuba } from '../geo.js';
import { data } from '../catalog.js';
import { haversineKm } from '../util.js';

let noteSeen = false;
const NOTE = 'Sua posição fica só neste aparelho: não é salva nem enviada. Com internet, o mapa (OpenStreetMap) recebe a área que você está vendo.';

/**
 * @param stops () => [{place, end}] of the selected day (or the whole plan)
 * @param day () => {today, now} for the selected day, null on the overview
 */
export function attachPosition({ root, map, container, stops, day }) {
  const layer = L.layerGroup().addTo(map);
  let fitted = false;
  container.insertAdjacentHTML('beforeend', `<div class="geo">
    <div class="geo-msg" role="status" hidden><span></span><button type="button" data-geo="dismiss" aria-label="Fechar aviso">✕</button></div>
    <div class="geo-buttons"><button type="button" class="geo-off" data-geo="off" hidden>Desligar</button>
      <button type="button" class="geo-btn" data-geo="main" aria-pressed="false">${icon3d('compass')}<span>Minha posição</span></button></div></div>`);
  const box = container.querySelector('.geo');
  const msg = box.querySelector('.geo-msg');
  let dismissed = '';

  const tracker = createTracker(render);

  function paint() {
    const { fix } = tracker.state;
    root.querySelectorAll('[data-dist]').forEach((el) => {
      const place = data.byId.get(el.dataset.dist);
      el.textContent = fix && place ? `${awayText(fix, place)} (em linha reta)` : '';
    });
    root.querySelectorAll('.stop.near').forEach((li) => li.classList.remove('near'));
    root.querySelectorAll('.near-label').forEach((el) => el.remove());
    const when = day();
    if (!fix || !when || !inUbatuba(fix)) return;
    const focus = focusStop(fix, stops(), when);
    const el = focus && root.querySelector(`.stop [data-dist="${focus.id}"]`);
    if (!el) return;
    el.closest('.stop').classList.add('near');
    el.insertAdjacentHTML('beforebegin', `<span class="near-label">${focus.label}</span>`);
  }

  function fit() {
    const { fix } = tracker.state;
    if (!fix || !inUbatuba(fix)) return;
    const points = [[fix.lat, fix.lng], ...stops().map((s) => [s.place.lat, s.place.lng])];
    map.fitBounds(points, { paddingTopLeft: [44, 56], paddingBottomRight: [44, 70], maxZoom: 14, animate: false });
  }

  function render(state) {
    const { on, fix, error } = state;
    const notes = [];
    if (error) notes.push(error);
    if (fix && !inUbatuba(fix)) notes.push(`Você está a ${Math.round(haversineKm(fix, UBATUBA))} km de Ubatuba.`);
    if (fix && fix.accuracy > WEAK_M) notes.push(`Sinal fraco: precisão de cerca de ${Math.round(fix.accuracy)} m.`);
    if (on && !noteSeen) notes.push(NOTE);
    const text = notes.join(' ');
    msg.querySelector('span').textContent = text;
    msg.hidden = !text || text === dismissed;

    const button = box.querySelector('.geo-btn');
    button.setAttribute('aria-pressed', String(on));
    button.classList.toggle('locating', on && !fix);
    button.querySelector('span').textContent = !on ? 'Minha posição' : fix ? 'Centralizar' : 'Localizando…';
    box.querySelector('.geo-off').hidden = !on;

    layer.clearLayers();
    if (fix) {
      L.circle([fix.lat, fix.lng], { radius: fix.accuracy, color: '#1976ff', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(layer);
      const cone = fix.heading === null ? '' : `<i style="rotate:${Math.round(fix.heading)}deg"></i>`;
      L.marker([fix.lat, fix.lng], {
        interactive: false, keyboard: false, zIndexOffset: 900,
        icon: L.divIcon({ className: 'pin-wrap', iconSize: [22, 22], iconAnchor: [11, 11], html: `<span class="me">${cone}<b></b></span>` }),
      }).addTo(layer);
      if (!fitted) { fitted = true; fit(); }
    }
    paint();
  }

  box.addEventListener('click', (e) => {
    const act = e.target.closest('[data-geo]')?.dataset.geo;
    if (act === 'dismiss') {
      noteSeen = true;
      dismissed = msg.querySelector('span').textContent;
      msg.hidden = true;
    } else if (act === 'off') {
      noteSeen = true;
      fitted = false;
      tracker.stop();
    } else if (act === 'main') {
      dismissed = '';
      if (!tracker.state.on) tracker.start();
      else { fit(); render(tracker.state); }
    }
  });

  return { paint, destroy: () => { tracker.destroy(); layer.remove(); } };
}
