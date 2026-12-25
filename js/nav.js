// Makes the Android back button behave: close the open layer first, then go up a screen.
const layers = [];
const trail = [location.hash || '#/'];
let replacing = false;

export function openLayer(onClose) {
  layers.push(onClose);
  history.pushState({ depth: layers.length }, '');
}

export function closeLayer() {
  if (layers.length) history.back();
}

/** Go to a parent screen without piling up history entries. */
export function goUp(hash) {
  if (trail.at(-2) === hash) history.back();
  else goReplace(hash);
}

export function goReplace(hash) {
  replacing = true;
  location.replace(hash);
}

window.addEventListener('popstate', (e) => {
  const depth = e.state?.depth || 0;
  while (layers.length > depth) layers.pop()();
});
window.addEventListener('hashchange', () => {
  const hash = location.hash || '#/';
  if (replacing) trail[trail.length - 1] = hash;
  else if (trail.at(-2) === hash) trail.pop();
  else if (trail.at(-1) !== hash) trail.push(hash);
  replacing = false;
});
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a[data-up]');
  if (!link || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  goUp(link.getAttribute('href'));
});
