import { loadData } from './catalog.js';
import { renderCreate } from './views/create.js';
import { renderCredits } from './views/credits.js';
import { renderHome } from './views/home.js';
import { renderSwipe } from './views/swipe.js';
import { renderList } from './views/family.js';
import { renderShared } from './views/share.js';
import { renderTrip } from './views/trip.js';
import './install.js'; // must listen for beforeinstallprompt early
import { registerWorker } from './update.js';
import { data } from './catalog.js';
import { warmGallery } from './offline.js';

const app = document.getElementById('app');
let cleanup;

function route() {
  cleanup?.();
  cleanup = undefined;
  const [, page, id, sub] = location.hash.split('/');
  app.replaceChildren();
  const view = document.createElement('div'); // fresh node so listeners never pile up
  view.className = 'view';
  app.append(view);
  if (page === 'new') cleanup = renderCreate(view);
  else if (page === 'trip' && sub === 'swipe') cleanup = renderSwipe(view, id);
  else if (page === 'trip') cleanup = renderTrip(view, id);
  else if (page === 's') cleanup = renderShared(view, id || '');
  else if (page === 'l') cleanup = renderList(view, id || '');
  else if (page === 'credits') cleanup = renderCredits(view);
  else cleanup = renderHome(view);
  window.scrollTo(0, 0);
}

registerWorker();

loadData()
  .then(() => { window.addEventListener('hashchange', route); route(); setTimeout(() => warmGallery(data.places).catch(() => {}), 4000); })
  .catch((e) => {
    console.error(e);
    app.innerHTML = '<div class="page"><h1>Ubatuba na Mão</h1><p>Não foi possível carregar os dados dos lugares. Verifique a conexão e recarregue a página.</p></div>';
  });
