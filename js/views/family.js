// "Família": send my list, see everybody's matches, and the screen that receives a list.
import { data } from '../catalog.js';
import { attach, matches } from '../family.js';
import { haptic, icon3d } from '../icons.js';
import { closeLayer, goReplace, openLayer } from '../nav.js';
import { cleanName, decodeList, encodeList } from '../share.js';
import { getMe, keepForLater, loadTrips, persist, setMyName } from '../store.js';
import { toast } from '../toast.js';
import { esc, plural, shortDate, shortName } from '../util.js';
import { hideBrokenImages, nameHtml, thumb, topbar } from './common.js';
import { appUrl, sendLink } from './share.js';

const ICON = { super: 'star', like: 'heart', maybe: 'thinking', dislike: 'cross' };
const SAYS = { super: 'quer muito', like: 'quer ir', maybe: 'talvez', dislike: 'não quer' };
const TEXT = 'Minha lista de lugares em Ubatuba. Abra e junte com a sua:';

const row = (m) => `<li>${thumb(m.place)}<div><strong>${nameHtml(m.place)}</strong>
  <p class="votes">${m.votes.map((v) => `<span aria-label="${esc(v.name)} ${SAYS[v.verdict]}">${icon3d(ICON[v.verdict])}${esc(v.name)}</span>`).join('')}</p></div></li>`;
const section = (title, list) => (list.length ? `<h3>${title} (${list.length})</h3><ul>${list.map(row).join('')}</ul>` : '');

export function openFamily(root, trip, onChange = () => {}) {
  if (root.querySelector('dialog.family')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'family';
  dialog.setAttribute('aria-labelledby', 'family-title');
  const mine = () => Object.keys(trip.swipes).filter((id) => data.byId.has(id)).length;
  const paint = () => {
    const members = trip.family || [];
    const all = matches(trip, data.places);
    dialog.innerHTML = `<div class="dialog-head"><h2 id="family-title">Família</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button></div>
      <form class="card send-list"><strong>Enviar minha lista</strong>
        ${mine() ? `<label>Seu apelido <input type="text" name="nick" maxlength="20" autocomplete="nickname" required value="${esc(getMe().name)}"></label>
        <button class="btn primary block">${icon3d('heart')}Enviar pelo WhatsApp</button>
        <button type="button" class="btn ghost block" data-other>Outro app ou copiar link</button>
        <p class="small muted">Vão só o apelido e as escolhas. Mudou de ideia? Envie de novo: a lista nova substitui a antiga.</p>` : '<p>Escolha alguns lugares primeiro. Depois volte aqui para enviar.</p>'}</form>
      ${members.length ? `<h3>Listas recebidas</h3><ul class="members">${members.map((m) => `<li><div><strong>${esc(m.name)}</strong><small class="muted">${plural(Object.keys(m.swipes).length, 'escolha', 'escolhas')} · recebida em ${esc(shortDate(new Date(m.at).toLocaleDateString('sv-SE')))}</small></div><button type="button" class="btn ghost small-btn" data-drop="${esc(m.id)}">Remover</button></li>`).join('')}</ul>
        ${section('Match da família: todos querem', all.filter((x) => x.everyone))}
        ${section('Mais de uma pessoa quer', all.filter((x) => !x.everyone && x.count > 1))}
        ${section('Uma pessoa quer', all.filter((x) => !x.everyone && x.count === 1))}
        <p class="small muted">No roteiro, o que mais gente quer ganha prioridade. Se ele já estiver pronto, toque em Refazer roteiro.</p>`
    : '<p class="muted">Peça para cada um enviar a lista. Ao abrir o link recebido, os lugares em comum aparecem aqui.</p>'}`;
    hideBrokenImages(dialog);
  };
  paint();
  root.append(dialog);
  const link = async () => {
    const input = dialog.querySelector('[name=nick]');
    const name = cleanName(input.value);
    if (!name) { input.value = ''; input.reportValidity(); return ''; }
    setMyName(name);
    return `${appUrl()}#/l/${await encodeList({ ...getMe(), swipes: trip.swipes })}`;
  };
  dialog.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = await link();
    if (url) window.open(`https://wa.me/?text=${encodeURIComponent(`${TEXT} ${url}`)}`, '_blank', 'noopener');
  });
  dialog.addEventListener('click', async (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) { closeLayer(); return; }
    if (e.target.closest('[data-other]')) {
      const url = await link();
      if (url) sendLink(url, 'Lista de lugares em Ubatuba', TEXT);
      return;
    }
    const id = e.target.closest('[data-drop]')?.dataset.drop;
    if (!id) return;
    trip.family = trip.family.filter((m) => m.id !== id);
    persist();
    onChange();
    paint();
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
  dialog.showModal();
  dialog.tabIndex = -1;
  dialog.focus();
  openLayer(() => { dialog.close(); dialog.remove(); });
}

export function renderList(root, payload) {
  let alive = true;
  root.innerHTML = `${topbar('Lista recebida')}<main class="page"><p>Abrindo o link…</p></main>`;
  const main = root.querySelector('main');
  const problem = (title, text) => { main.innerHTML = `<div class="card empty">${icon3d('compass', 'hero-icon')}<h2>${title}</h2><p>${esc(text)}</p><a class="btn primary" href="#/" data-up>Ir para o início</a></div>`; };
  decodeList(payload, new Set(data.byId.keys())).then((person) => {
    if (!alive) return;
    if (person.id === getMe().id) { problem('Esta lista é sua', 'Envie o link para a família. Quem abrir junta a sua lista com a dela.'); return; }
    const trips = loadTrips();
    const by = (v) => Object.entries(person.swipes).filter(([, x]) => x === v).map(([id]) => shortName(data.byId.get(id).name));
    const line = (v, title) => (by(v).length ? `<p>${icon3d(ICON[v])}<strong>${title}:</strong> ${esc(by(v).join(' · '))}</p>` : '');
    main.innerHTML = `<div class="card shared-head">${icon3d('heart', 'hero-icon')}<h2>Lista de ${esc(person.name)}</h2><p class="muted">${plural(Object.keys(person.swipes).length, 'escolha', 'escolhas')}</p></div>
      <div class="card list-lines">${line('super', 'Quer muito')}${line('like', 'Quer ir')}${line('maybe', 'Talvez')}${line('dislike', 'Não quer')}</div>
      ${trips.length > 1 ? `<label class="card">Juntar com qual viagem? <select>${trips.map((t, i) => `<option value="${i}">Ubatuba, ${esc(shortDate(t.dates[0]))} a ${esc(shortDate(t.dates.at(-1)))}</option>`).join('')}</select></label>` : ''}
      <button type="button" class="btn primary big block" data-join>${trips.length ? 'Juntar com a minha viagem' : 'Guardar e criar minha viagem'}</button>
      <a class="btn ghost block" href="#/" data-up>Agora não</a>`;
    main.querySelector('[data-join]').addEventListener('click', () => {
      haptic(25);
      if (!trips.length) { keepForLater(person); goReplace('#/new'); return; }
      const trip = trips[Number(main.querySelector('select')?.value || 0)];
      if (!attach(trip, person)) { toast('Limite de 6 listas. Remova uma em Família.'); return; }
      toast(persist() ? `Lista de ${person.name} adicionada.` : 'Não foi possível salvar neste navegador.');
      goReplace(`#/trip/${trip.id}`);
    });
  }).catch((e) => {
    if (!alive) return;
    console.warn('shared list', e);
    problem('Não deu para abrir', e.name === 'Error' && e.message ? e.message : 'Link inválido.');
  });
  return () => { alive = false; };
}
