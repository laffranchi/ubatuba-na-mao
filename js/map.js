// Leaflet wrapper: vector basemap (works offline) with OSM tiles on top when online.
/* global L */
import { data } from './catalog.js';
import { esc, shortName } from './util.js';

export const DAY_COLORS = ['#e2683c', '#1d7fb8', '#2f8f4e', '#9b4fb0', '#b87a0c', '#d23b6b', '#147f78', '#5a63c9', '#8a5a36', '#5f7d1f'];
const UBATUBA = [-23.434, -45.071];
const LINE = { coast: { color: '#2b8c99', weight: 2 }, highway: { color: '#c98a3d', weight: 3 }, road: { color: '#9aa79f', weight: 1.2 } };

export function createMap(el, { zoom = 11 } = {}) {
  const map = L.map(el, { zoomControl: false, attributionControl: true }).setView(UBATUBA, zoom);
  L.control.zoom({ position: 'topright' }).addTo(map);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors');

  map.createPane('base').style.zIndex = 150; // below the tile pane (200)
  if (data.basemap) {
    L.geoJSON(data.basemap, {
      pane: 'base', interactive: false,
      style: (f) => ({ pane: 'base', ...(LINE[f.properties?.kind] || LINE.road) }),
    }).addTo(map);
  }
  // Only tiles in view are requested (OSM tile policy forbids prefetching).
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 });
  const sync = () => (navigator.onLine ? tiles.addTo(map) : tiles.remove());
  sync();
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  map.on('unload', () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); });
  return map;
}

const pin = (color, text, [dx, dy] = [0, 0]) => L.divIcon({
  className: 'pin-wrap', iconSize: [34, 44], iconAnchor: [17 - dx, 42 - dy], popupAnchor: [dx, dy - 40],
  html: `<span class="pin" style="--pin:${color}"><b>${esc(text)}</b></span>`,
});

// Some places share a point (boat departures, trailheads): fan their pins out, in screen pixels.
const FAN = [[0, 0], [24, -14], [-24, -14], [24, 18], [-24, 18], [0, -30]];
function spreader() {
  const used = new Map();
  return (p) => {
    const key = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
    const n = used.get(key) || 0;
    used.set(key, n + 1);
    return FAN[n % FAN.length];
  };
}

/**
 * @param days [{stops:[place], km}] ; selected = day index or null for the whole trip.
 * Lines join stops directly; they are not the road geometry.
 */
export function drawTrip(map, layer, { days, selected, lodging, extra = [], onSelect = () => {} }) {
  const open = (marker, place, day) => {
    marker.on('click', () => onSelect(place, day));
    marker.on('keypress', (e) => { if (e.originalEvent.key === 'Enter') onSelect(place, day); });
    return marker;
  };
  layer.clearLayers();
  const focus = [];
  const labels = [];
  const offset = spreader();
  if (lodging) {
    L.marker([lodging.lat, lodging.lng], { icon: pin('#0f3d42', '🏠'), title: 'Hospedagem', alt: 'Hospedagem' }).addTo(layer);
  }
  days.forEach((day, i) => {
    if (!day.stops.length) return;
    const color = DAY_COLORS[i % DAY_COLORS.length];
    const points = day.stops.map((p) => [p.lat, p.lng]);
    const dim = selected !== null && selected !== i;
    L.polyline(points, { color, weight: 3, dashArray: '6 6', opacity: dim ? 0.25 : 0.9, interactive: false }).addTo(layer);
    day.stops.forEach((p, k) => {
      const name = shortName(p.name);
      open(L.marker([p.lat, p.lng], { icon: pin(color, String(k + 1), offset(p)), opacity: dim ? 0.35 : 1, title: name, alt: name }), p, i).addTo(layer);
    });
    if (!dim) {
      const mid = [points.reduce((a, p) => a + p[0], 0) / points.length, points.reduce((a, p) => a + p[1], 0) / points.length];
      labels.push({ at: mid, color, text: `Dia ${i + 1} · ${Math.round(day.km)} km` });
      focus.push(...points);
    }
  });
  if (!focus.length) {
    for (const p of extra) {
      const name = shortName(p.name);
      open(L.marker([p.lat, p.lng], { icon: pin('#146b5a', '♥', offset(p)), title: name, alt: name }), p, null).addTo(layer);
      focus.push([p.lat, p.lng]);
    }
  }
  if (lodging) focus.push([lodging.lat, lodging.lng]);
  if (map.unmLabels) map.off('zoomend resize', map.unmLabels);
  if (focus.length) map.fitBounds(focus, { paddingTopLeft: [40, 56], paddingBottomRight: [40, 48], maxZoom: 13, animate: false });
  const markers = [];
  map.unmLabels = () => {
    markers.splice(0).forEach((m) => m.remove());
    if (focus.length) placeLabels(map, layer, labels, markers);
  };
  map.on('zoomend resize', map.unmLabels);
  map.unmLabels();
}

// Coloured pills placed one by one, each at the first free spot around its day.
const SPOTS = [[0, -52], [0, 30], [-86, -12], [86, -12], [0, -84], [0, 62], [-86, -48], [86, -48], [-86, 30], [86, 30], [0, -116], [0, 94]];
function placeLabels(map, layer, labels, markers) {
  const size = map.getSize();
  const taken = [{ x: 0, y: 0, w: 66, h: 66 }]; // back button
  const hits = (a) => taken.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
  for (const label of labels) {
    const at = map.latLngToContainerPoint(label.at);
    const w = 16 + label.text.length * 7;
    const h = 28;
    let box;
    for (const [dx, dy] of SPOTS) {
      box = { x: Math.max(4, Math.min(size.x - w - 4, at.x + dx - w / 2)), y: Math.max(4, Math.min(size.y - h - 34, at.y + dy - h / 2)), w, h };
      if (!hits(box)) break;
    }
    if (hits(box)) continue; // no free spot: tab colours still identify the day
    taken.push(box);
    const icon = L.divIcon({ className: 'pin-wrap', iconSize: [w, h], iconAnchor: [at.x - box.x, at.y - box.y], html: `<span class="day-pill" style="--pin:${label.color}">${esc(label.text)}</span>` });
    markers.push(L.marker(label.at, { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(layer));
  }
}
