// Live GPS position. It only ever lives in memory: never stored, shared or put in a request.
import { BOUNDS } from './share.js';
import { haversineKm } from './util.js';

export const UBATUBA = { lat: -23.434, lng: -45.071 };
export const WEAK_M = 200;
export const WATCH_OPTIONS = { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 };

export const inUbatuba = (p) => p.lat >= BOUNDS.latMin && p.lat <= BOUNDS.latMax && p.lng >= BOUNDS.lngMin && p.lng <= BOUNDS.lngMax;

/** 'a 350 m de você' / 'a 3,2 km de você'. Straight line, never a driving estimate. */
export function awayText(me, place) {
  const km = haversineKm(me, place);
  const text = km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)} m` : `${km.toLocaleString('pt-BR', { maximumFractionDigits: km < 20 ? 1 : 0 })} km`;
  return `a ${text} de você`;
}

export function errorText(code) {
  if (code === 1) return 'Localização bloqueada. No Chrome, toque no ícone à esquerda do endereço, abra Permissões e permita Localização. No app instalado: Configurações do Android, Apps, Chrome (ou Ubatuba), Permissões, Localização.';
  if (code === 3) return 'O GPS está demorando. Vá para um lugar aberto; continuo tentando.';
  if (code === 'insecure') return 'A localização só funciona em endereço seguro (HTTPS).';
  if (code === 'unsupported') return 'Este navegador não informa a localização.';
  return 'Não foi possível obter sua posição. Confira se o GPS do celular está ligado.';
}

/** Id of the stop to highlight: the next one by the clock when the day is today, else the closest. */
export function focusStop(me, stops, { today = false, now = 0 } = {}) {
  if (today) {
    const next = stops.find((s) => s.end > now);
    if (next) return { id: next.place.id, label: 'Próxima parada' };
  }
  const best = [...stops].sort((a, b) => haversineKm(me, a.place) - haversineKm(me, b.place))[0];
  return best ? { id: best.place.id, label: 'Mais perto de você' } : null;
}

/**
 * Watches the position while wanted and the page is visible.
 * State: {on, fix: {lat,lng,accuracy,heading}|null, error: string}
 */
export function createTracker(onChange, { geolocation = globalThis.navigator?.geolocation, doc = globalThis.document, secure = globalThis.isSecureContext !== false } = {}) {
  const state = { on: false, fix: null, error: '' };
  let watch = null;

  const pause = () => { if (watch !== null) geolocation.clearWatch(watch); watch = null; };
  const resume = () => {
    if (watch !== null || !state.on || doc.hidden) return;
    watch = geolocation.watchPosition(({ coords }) => {
      if (!state.on) return;
      state.fix = {
        lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy,
        heading: Number.isFinite(coords.heading) ? coords.heading : null,
      };
      state.error = '';
      onChange(state);
    }, (e) => {
      if (!state.on) return;
      state.error = errorText(e.code);
      if (e.code === 1) { pause(); state.on = false; state.fix = null; }
      onChange(state);
    }, WATCH_OPTIONS);
  };
  const visibility = () => (doc.hidden ? pause() : resume());
  doc.addEventListener('visibilitychange', visibility);

  const stop = () => { pause(); state.on = false; state.fix = null; state.error = ''; };
  return {
    state,
    start() {
      if (!geolocation || !secure) state.error = errorText(secure ? 'unsupported' : 'insecure');
      else { state.on = true; state.error = ''; resume(); }
      onChange(state);
    },
    stop() { stop(); onChange(state); },
    destroy() { stop(); doc.removeEventListener('visibilitychange', visibility); },
  };
}
