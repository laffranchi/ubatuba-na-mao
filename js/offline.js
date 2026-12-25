// Tells the user honestly whether the app is stored for offline use.
import { photosOf } from './util.js';

/** Stores the extra photos little by little; the service worker keeps what is fetched. */
export async function warmGallery(places) {
  if (!('serviceWorker' in navigator) || navigator.connection?.saveData) return;
  await navigator.serviceWorker.ready;
  for (const { src } of places.flatMap((p) => photosOf(p).slice(1))) {
    const url = new URL(src, document.baseURI).href;
    if (await caches.match(url)) continue;
    try { await fetch(url); } catch { return; }
  }
}

export async function offlineStatus(places) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) {
    return 'Modo offline indisponível neste endereço (precisa de HTTPS ou localhost).';
  }
  try {
    const ready = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 8000, null))]);
    if (!ready) return 'Ainda preparando o modo offline. Abra de novo com internet.';
    const needed = ['index.html', 'data/places.json', 'vendor/leaflet/leaflet.js', 'js/app.js'];
    const hits = await Promise.all(needed.map((u) => caches.match(new URL(u, document.baseURI).href)));
    if (!hits.every(Boolean)) return 'Ainda não foi salvo para usar offline.';
    const icons = await fetch('assets/3d/index.json').then((r) => r.json()).then((list) => Object.values(list).map((v) => v.file)).catch(() => []);
    const images = [...new Set([...places.flatMap((p) => photosOf(p).map((x) => x.src)), ...icons])];
    const saved = (await Promise.all(images.map((u) => caches.match(new URL(u, document.baseURI).href)))).filter(Boolean).length;
    if (saved < images.length) return `Salvo para usar offline. Ainda faltam ${images.length - saved} fotos: deixe aberto com internet.`;
    return '✓ Salvo para usar offline (o mapa offline é simplificado).';
  } catch {
    return 'Não foi possível verificar o modo offline.';
  }
}
