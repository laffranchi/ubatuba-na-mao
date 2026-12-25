import { REGION, categoryOf, data } from '../catalog.js';
import { haptic, icon3d } from '../icons.js';
import { FILTERS, cleanSelection, countByFilter, fullDeck, matchesFilter, toggleFilter } from '../filters.js';
import { familyWants, wantsText } from '../family.js';
import { isOpen, queue, settle } from '../picks.js';
import { getTrip, persist } from '../store.js';
import { esc, fmtDur, photosOf, plural, shortName } from '../util.js';
import { chipsHtml, paintChips } from './chips.js';
import { guideSeen, openGuide } from './coach.js';
import { hideBrokenImages, nameHtml } from './common.js';
import { openPicks } from './picks.js';
import { openPlace, ratingBadge } from './place.js';

const THRESHOLD_X = 90;
const THRESHOLD_Y = 100;
const FLICK = 0.55; // px per ms
const DIRECTION = { dislike: [-1, 0], like: [1, 0], super: [0, -1], maybe: [0, 1] };
const STAMP = { dislike: 'nope', like: 'yes', super: 'love', maybe: 'maybe' };

function cardHtml(place, again, fans) {
  const c = categoryOf(place);
  const photos = photosOf(place);
  const src = photos[0]?.src;
  return `<div class="face">
      ${icon3d(c.icon, 'face-icon')}
      ${src ? `<img class="photo" src="${esc(src)}" alt="Foto de ${esc(shortName(place.name))}" draggable="false">` : ''}
    </div>
    <div class="gloss"></div>
    ${photos.length > 1 ? `<div class="bars" aria-hidden="true">${photos.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}
    <div class="caption">
      ${again ? `<p class="again">${icon3d('thinking')}Você marcou talvez. E agora?</p>` : ''}
      ${fans.length ? `<p class="again fans">${icon3d('heart')}${esc(wantsText(fans))}</p>` : ''}
      <p class="pills"><span>${icon3d(c.icon)}${esc(c.label)}</span><span>${esc(REGION[place.region] || place.region)}</span><span>${fmtDur(place.durationMin)}</span>${ratingBadge(place)}</p>
      <h2>${nameHtml(place)}</h2>
      <button type="button" class="btn glass" data-details>Ver detalhes</button>
    </div>`;
}

export function renderSwipe(root, id) {
  const trip = getTrip(id);
  if (!trip) { location.replace('#/'); return undefined; }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const all = fullDeck(data.places, trip);
  let filter = cleanSelection(trip.filter);
  let deck = all.filter((p) => matchesFilter(p, filter));
  let fronts = []; // places brought back by undo stay on top, even outside the filter
  const history = [];
  const cards = new Map(); // place id -> element currently in the stack
  const timers = new Set();
  const back = `#/trip/${trip.id}`;
  const pending = () => [...fronts.filter((p) => isOpen(trip, p.id)), ...queue(trip, deck).filter((p) => !fronts.includes(p))];
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };

  root.innerHTML = `<div class="swipe">
    <header class="topbar"><a class="icon-btn" href="${esc(back)}" data-up aria-label="Voltar">←</a><h1>Descobrir</h1>
      <button type="button" class="likes" data-picks aria-label="Minhas escolhas: ver e mudar">${icon3d('heart')}<b id="likes">0</b></button>
      <a class="btn secondary small-btn" href="${esc(back)}" data-up>Concluir</a></header>
    ${chipsHtml()}
    <div class="progress" role="progressbar" aria-label="Lugares avaliados" aria-valuemin="0"><i></i></div>
    <p class="count" id="count" aria-live="polite"></p>
    <div class="deck" id="deck"><div class="stamps" aria-hidden="true">${icon3d('cross', 'stamp nope')}${icon3d('heart', 'stamp yes')}${icon3d('star', 'stamp love')}${icon3d('thinking', 'stamp maybe')}</div>
      <button type="button" class="help" data-help aria-label="Como escolher os lugares">?</button></div>
    <div class="actions">
      <button type="button" class="round small-round" data-act="undo" aria-label="Desfazer"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/></svg></button>
      <button type="button" class="round nope" data-act="dislike" aria-label="Não quero (seta esquerda)">${icon3d('cross')}</button>
      <button type="button" class="round maybe" data-act="maybe" aria-label="Talvez (seta para baixo)">${icon3d('thinking')}</button>
      <button type="button" class="round love" data-act="super" aria-label="Quero muito (seta para cima)">${icon3d('star')}</button>
      <button type="button" class="round yes" data-act="like" aria-label="Quero (seta direita)">${icon3d('heart')}</button>
    </div>
    <p class="sr-only">Arraste o cartão: esquerda não quero, direita quero, para cima quero muito, para baixo talvez.</p>
  </div>`;
  const deckEl = root.querySelector('#deck');
  const button = (verdict) => root.querySelector(`[data-act="${verdict}"]`);
  const rest = (depth) => `translate3d(0, ${depth * 16}px, 0) scale(${1 - depth * 0.055})`;

  function setDepth(card, depth, place) {
    const top = depth === 0;
    card.classList.toggle('top', top);
    card.style.zIndex = String(10 - depth);
    card.style.transformOrigin = '50% 100%';
    card.style.transform = rest(depth);
    card.style.opacity = '1';
    card.inert = !top;
    card.setAttribute('aria-hidden', String(!top));
    card.setAttribute('aria-label', shortName(place.name));
  }

  function makeCard(place) {
    const card = document.createElement('article');
    const c = categoryOf(place);
    card.className = 'card-swipe';
    card.style.setProperty('--c1', c.colors[0]);
    card.style.setProperty('--c2', c.colors[1]);
    card.innerHTML = cardHtml(place, trip.swipes[place.id] === 'maybe', familyWants(trip, place.id));
    hideBrokenImages(card);
    drag(card, place);
    return card;
  }

  function header() {
    const left = deck.filter((p) => isOpen(trip, p.id)).length;
    const seen = deck.length - left;
    root.querySelector('#count').textContent = `${Math.min(seen + 1, deck.length)} de ${deck.length}`;
    root.querySelector('.progress i').style.transform = `scaleX(${deck.length ? seen / deck.length : 1})`;
    root.querySelector('.progress').setAttribute('aria-valuemax', String(deck.length));
    root.querySelector('.progress').setAttribute('aria-valuenow', String(seen));
    root.querySelector('#likes').textContent = String(all.filter((p) => ['like', 'super'].includes(trip.swipes[p.id])).length);
    paintChips(root, filter, countByFilter(all.filter((p) => isOpen(trip, p.id))), 'por ver');
    button('undo').disabled = !history.length;
    for (const v of Object.keys(DIRECTION)) button(v).disabled = !pending().length;
  }

  function sync() {
    const next = pending().slice(0, 3);
    for (const [key, card] of cards) {
      if (!next.some((p) => p.id === key)) { card.remove(); cards.delete(key); }
    }
    next.forEach((place, depth) => {
      let card = cards.get(place.id);
      if (!card) {
        card = makeCard(place);
        cards.set(place.id, card);
        card.style.transform = rest(depth + 1);
        card.style.opacity = '0';
        deckEl.append(card);
        card.getBoundingClientRect(); // commit the start state so it can transition
      }
      setDepth(card, depth, place);
    });
    header();
    if (next.length) deckEl.querySelector('.done')?.remove();
    else { deckEl.querySelector('.done')?.remove(); celebrate(); }
  }

  function celebrate() {
    const picks = all.filter((p) => ['like', 'super'].includes(trip.swipes[p.id])).length;
    const open = countByFilter(all.filter((p) => isOpen(trip, p.id)));
    const names = ['heart', 'star', 'sparkles', 'wave', 'tropical-fish'];
    const confetti = reduced.matches || open.tudo ? '' : Array.from({ length: 22 }, (_, i) => `<span class="confetti" style="left:${(i * 37) % 92}%;animation-delay:${(i % 8) * 0.09}s;animation-duration:${1.6 + (i % 5) * 0.25}s">${icon3d(names[i % names.length])}</span>`).join('');
    const others = FILTERS.filter((f) => open[f.id]);
    deckEl.insertAdjacentHTML('beforeend', `<div class="done">${confetti}${icon3d(open.tudo ? 'compass' : 'party', 'hero-icon')}
      <h2>${open.tudo ? 'Acabou nesta categoria' : 'Você viu tudo!'}</h2><p>${plural(picks, 'lugar escolhido', 'lugares escolhidos')}.</p>
      ${open.tudo ? `<p class="muted">Quer ver outra coisa?</p><div class="others">${others.map((f) => `<button type="button" class="btn ghost small-btn" data-go="${f.id}">${icon3d(f.icon)}${esc(f.label)} (${open[f.id]})</button>`).join('')}
        <button type="button" class="btn ghost small-btn" data-go="tudo">${icon3d('sparkles')}Ver tudo (${open.tudo})</button></div>` : ''}
      <button type="button" class="btn ghost small-btn" data-picks>Rever minhas escolhas</button>
      <a class="btn primary" href="${esc(back)}" data-up>Ver meu roteiro</a></div>`);
    haptic([30, 50, 30, 50, 60]);
  }

  function choose(next) {
    filter = next;
    trip.filter = next;
    persist();
    deck = all.filter((p) => matchesFilter(p, filter));
    fronts = [];
    deckEl.querySelector('.done')?.remove();
    sync();
  }

  function feedback(card, dx, dy) {
    const vertical = Math.abs(dy) > Math.abs(dx);
    const amount = {
      nope: vertical ? 0 : Math.max(0, -dx / THRESHOLD_X),
      yes: vertical ? 0 : Math.max(0, dx / THRESHOLD_X),
      love: vertical ? Math.max(0, -dy / THRESHOLD_Y) : 0,
      maybe: vertical ? Math.max(0, dy / THRESHOLD_Y) : 0,
    };
    for (const [name, raw] of Object.entries(amount)) {
      const v = Math.min(1, raw);
      const stamp = deckEl.querySelector(`.stamp.${name}`);
      stamp.style.opacity = String(v);
      stamp.style.transform = `translate(-50%, -50%) scale(${0.35 + v * 0.75}) rotate(${(1 - v) * -18}deg)`;
    }
    for (const [verdict, name] of Object.entries(STAMP)) {
      button(verdict).style.scale = String(1 + Math.min(1, amount[name]) * 0.18);
    }
  }

  const relaxButtons = () => { for (const v of Object.keys(DIRECTION)) button(v).style.scale = ''; };

  // Cards underneath rise as the top one moves away.
  function lift(progress) {
    pending().slice(1, 3).forEach((p, i) => {
      const card = cards.get(p.id);
      if (card) card.style.transform = rest(i + 1 - progress);
    });
  }

  function decide(verdict, from) {
    const place = pending()[0];
    const card = place && cards.get(place.id);
    if (!card) return;
    const before = trip.swipes[place.id];
    history.push({ id: place.id, verdict, before });
    settle(trip, place.id, verdict === 'maybe' && before === 'maybe');
    fronts = fronts.filter((p) => p !== place);
    trip.swipes[place.id] = verdict;
    trip.swipedAt = { ...trip.swipedAt, [place.id]: Date.now() }; // for a future sync between phones
    if (verdict !== 'dislike') trip.removed = (trip.removed || []).filter((x) => x !== place.id);
    else delete trip.pins[place.id];
    persist();
    haptic(verdict === 'super' ? [20, 40, 20] : 15);

    cards.delete(place.id);
    card.classList.remove('top', 'dragging');
    card.classList.add('flying');
    card.inert = true;
    const [x, y] = DIRECTION[verdict];
    feedback(card, x * 200, y * 200);
    later(() => feedback(card, 0, 0), 260);
    relaxButtons();
    const drift = from || { dx: 0, dy: 0 };
    if (reduced.matches) card.remove();
    else {
      card.style.transform = `translate3d(${x ? x * deckEl.clientWidth * 1.5 : drift.dx}px, ${y ? y * deckEl.clientHeight * 1.4 : drift.dy * 1.6}px, 0) rotate(${x * 24}deg)`;
      card.style.opacity = '0';
      later(() => card.remove(), 420);
    }
    sync();
  }

  function undo() {
    const last = history.pop();
    if (!last) return;
    if (last.before) trip.swipes[last.id] = last.before;
    else delete trip.swipes[last.id];
    settle(trip, last.id, false);
    trip.swipedAt = { ...trip.swipedAt, [last.id]: Date.now() };
    const back = data.byId.get(last.id);
    fronts = [back, ...fronts.filter((p) => p !== back)];
    deckEl.querySelector('.done')?.remove();
    persist();
    sync();
    const card = cards.get(last.id);
    if (!card || reduced.matches) return;
    const [x, y] = DIRECTION[last.verdict];
    card.classList.add('dragging');
    card.style.transform = `translate3d(${x * 130}%, ${y * 120}%, 0) rotate(${x * 20}deg)`;
    card.getBoundingClientRect();
    card.classList.remove('dragging');
    card.style.transform = rest(0);
  }

  // Tapping the right side of the photo shows the next one, the left side the previous one.
  function flip(card, place, step) {
    const photos = photosOf(place);
    const at = Number(card.dataset.photo || 0);
    const next = Math.max(0, Math.min(photos.length - 1, at + step));
    if (next === at) return;
    card.dataset.photo = String(next);
    card.querySelectorAll('.bars i').forEach((bar, i) => bar.classList.toggle('on', i === next));
    let img = card.querySelector('.photo');
    if (!img) {
      img = Object.assign(document.createElement('img'), { className: 'photo', draggable: false });
      card.querySelector('.face').append(img);
    }
    img.alt = `Foto ${next + 1} de ${photos.length}: ${shortName(place.name)}`;
    img.src = photos[next].src;
    img.onerror = () => img.remove();
    if (photos[next + 1]) new Image().src = photos[next + 1].src;
    haptic(8);
  }

  function drag(card, place) {
    let g = null;
    let frame = 0;
    const paint = () => {
      frame = 0;
      if (!g) return;
      const { dx, dy, side } = g;
      const clamp = (v, m) => Math.max(-m, Math.min(m, v));
      card.style.transform = reduced.matches ? `translate3d(${dx}px, ${dy}px, 0)`
        : `perspective(1100px) translate3d(${dx}px, ${dy}px, 0) rotate(${(dx / 17) * side}deg) rotateY(${clamp(dx / 14, 14)}deg) rotateX(${clamp(-dy / 18, 10)}deg)`;
      if (!reduced.matches) card.querySelector('.face').style.transform = `translate3d(${clamp(-dx * 0.04, 6)}px, ${clamp(-dy * 0.04, 6)}px, 0)`;
      feedback(card, dx, dy);
      lift(Math.min(1, Math.hypot(dx, dy) / 160));
    };
    const move = (e) => {
      if (!g || e.pointerId !== g.id) return;
      g.dx = e.clientX - g.x;
      g.dy = e.clientY - g.y;
      g.trail.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      while (g.trail.length > 2 && e.timeStamp - g.trail[0].t > 100) g.trail.shift();
      frame ||= requestAnimationFrame(paint);
    };
    const release = (e) => {
      if (!g || e.pointerId !== g.id) return undefined;
      const { dx, dy, trail } = g;
      g = null;
      cancelAnimationFrame(frame);
      frame = 0;
      card.classList.remove('dragging');
      if (e.type === 'pointerup') {
        const first = trail[0];
        const span = Math.max(16, e.timeStamp - first.t);
        const vx = (e.clientX - first.x) / span;
        const vy = (e.clientY - first.y) / span;
        const vertical = Math.abs(dy) > Math.abs(dx);
        if (vertical && (-dy > THRESHOLD_Y || (vy < -FLICK && -dy > 40))) return decide('super', { dx, dy });
        if (vertical && (dy > THRESHOLD_Y || (vy > FLICK && dy > 40))) return decide('maybe', { dx, dy });
        if (!vertical && (dx > THRESHOLD_X || (vx > FLICK && dx > 30))) return decide('like', { dx, dy });
        if (Math.hypot(dx, dy) < 8) {
          const box = card.getBoundingClientRect();
          flip(card, place, e.clientX - box.left < box.width * 0.35 ? -1 : 1);
        }
        if (!vertical && (dx < -THRESHOLD_X || (vx < -FLICK && dx < -30))) return decide('dislike', { dx, dy });
      }
      card.querySelector('.face').style.transform = '';
      feedback(card, 0, 0);
      relaxButtons();
      card.style.transform = rest(0);
      lift(0);
      return undefined;
    };
    card.addEventListener('pointerdown', (e) => {
      if (!card.classList.contains('top') || e.button > 0 || e.target.closest('button, a')) return;
      e.preventDefault(); // no text selection or native image drag
      const box = card.getBoundingClientRect();
      // Rotate around the point that was grabbed.
      card.style.transformOrigin = `${e.clientX - box.left}px ${e.clientY - box.top}px`;
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, side: e.clientY - box.top > box.height / 2 ? -1 : 1, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
      card.setPointerCapture(e.pointerId);
      card.classList.add('dragging');
    });
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
  }

  root.querySelector('.filters').addEventListener('click', (e) => {
    const id = e.target.closest('[data-filter]')?.dataset.filter;
    if (id) choose(toggleFilter(filter, id));
  });
  deckEl.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]')?.dataset.go;
    if (go) {
      choose(toggleFilter([], go));
      root.querySelector(`[data-filter="${go}"]`).focus();
      return;
    }
    if (e.target.closest('[data-help]')) { openGuide(root); return; }
    if (!e.target.closest('[data-details]')) return;
    openPlace(root, pending()[0], { trip });
  });
  root.addEventListener('click', (e) => {
    if (!e.target.closest('[data-picks]')) return;
    openPicks(root, trip, all, (changed) => {
      for (let i = history.length - 1; i >= 0; i -= 1) if (history[i].id === changed) history.splice(i, 1);
      sync();
    });
  });
  root.querySelector('.actions').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'undo') undo();
    else if (act) decide(act);
  });
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || root.querySelector('dialog[open]') || e.target.closest?.('.filters')) return;
    const verdict = { ArrowLeft: 'dislike', ArrowRight: 'like', ArrowUp: 'super', ArrowDown: 'maybe' }[e.key];
    if (verdict) { e.preventDefault(); decide(verdict); }
    else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
  };
  document.addEventListener('keydown', onKey);
  sync();
  if (!guideSeen()) openGuide(root);
  // A remembered choice further down the row must be visible.
  const row = root.querySelector('.filters');
  const chosen = filter.length && row.querySelector(`[data-filter="${filter[0]}"]`);
  if (chosen) row.scrollLeft = chosen.offsetLeft - row.offsetLeft - 12;
  return () => { timers.forEach(clearTimeout); document.removeEventListener('keydown', onKey); };
}
