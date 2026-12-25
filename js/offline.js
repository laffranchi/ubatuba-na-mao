// Tells the user honestly whether the app is stored for offline use.
import { safeImg } from './util.js';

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
    const images = [...new Set([...places.map((p) => safeImg(p.photo?.src)).filter(Boolean), ...icons])];
    const saved = (await Promise.all(images.map((u) => caches.match(new URL(u, document.baseURI).href)))).filter(Boolean).length;
    if (saved < images.length) return `Salvo para usar offline, mas faltam ${images.length - saved} imagem(ns).`;
    return '✓ Salvo para usar offline (o mapa offline é simplificado).';
  } catch {
    return 'Não foi possível verificar o modo offline.';
  }
}
