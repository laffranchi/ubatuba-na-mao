// Registers the service worker and asks before switching to a new version.
import { toast } from './toast.js';

export function registerWorker() {
  if (!('serviceWorker' in navigator)) return;
  let accepted = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (accepted) location.reload(); });
  const offer = (worker) => toast('Nova versão disponível', {
    label: 'Atualizar',
    run: () => { accepted = true; worker.postMessage('SKIP_WAITING'); },
  });
  navigator.serviceWorker.register('sw.js').then((registration) => {
    const watch = (worker) => {
      if (!worker) return;
      const check = () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker); };
      worker.addEventListener('statechange', check);
      check();
    };
    watch(registration.waiting);
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
  }).catch((e) => console.warn('service worker', e));
}
