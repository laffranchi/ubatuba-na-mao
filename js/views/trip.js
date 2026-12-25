/* global L */
import { ACCESS, REGION, WHO, categoryOf, data } from '../catalog.js';
import { WHO_ICON, haptic, icon3d, weatherIcon } from '../icons.js';
import { DAY_COLORS, createMap, drawTrip } from '../map.js';
import { closeLayer, openLayer } from '../nav.js';
import { offlineStatus } from '../offline.js';
import { openFamily } from './family.js';
import { openPicks } from './picks.js';
import { matches } from '../family.js';
import { isRainy, makeContext, needsDryDay, planTrip, rankDeck, reasonFor, scheduleDay } from '../planner.js';
import { getTrip, persist } from '../store.js';
import { countByFilter, matchesFilter, plain, toggleFilter } from '../filters.js';
import { gmapsUrl, wazeUrl } from '../links.js';
import { chipsHtml, paintChips } from './chips.js';
import { esc, fmtDur, longDate, plural, safeImg, shortDate, shortName, toHHMM, toMin, todaySP } from '../util.js';
import { describeCode, getWeather } from '../weather.js';
import { hideBrokenImages, nameHtml, thumb } from './common.js';
import { openPlace, ratingBadge } from './place.js';
import { openShare } from './share.js';
import { attachPosition } from './position.js';

const selectedTab = new Map(); // trip id -> day index or null, kept across navigation

const point = (p) => `${p.lat},${p.lng}`;
function mapsUrl(points) {
  if (points.length < 2) {
    return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: point(points[0]), travelmode: 'driving' })}`;
  }
  const params = { api: '1', origin: point(points[0]), destination: point(points.at(-1)), travelmode: 'driving' };
  const via = points.slice(1, -1).slice(0, 9);
  if (via.length) params.waypoints = via.map(point).join('|');
  return `https://www.google.com/maps/dir/?${new URLSearchParams(params)}`;
}

const quick = (place) => `<div class="quick">
  <button type="button" class="chip-btn" data-info="${esc(place.id)}">Detalhes</button>
  <a class="chip-btn" href="${esc(wazeUrl(place))}" target="_blank" rel="noopener noreferrer">Waze</a>
  <a class="chip-btn" href="${esc(gmapsUrl(place))}" target="_blank" rel="noopener noreferrer">Maps</a></div>`;

const when = (ms) => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function renderTrip(root, id) {
  const trip = getTrip(id);
  if (!trip) { location.replace('#/'); return undefined; }
  trip.pins ||= {};
  trip.removed ||= [];
  let tab = selectedTab.get(id) ?? null;
  let weather = { byDate: {}, failed: false, loading: true };
  let offline = 'Verificando modo offline…';
  let alive = true;
  let editing = false;

  root.innerHTML = `<div class="trip">
    <div class="trip-map"><div id="map" role="application" aria-label="Mapa do roteiro"></div>
      <a class="icon-btn map-back" href="#/" data-up aria-label="Voltar para suas viagens">←</a></div>
    <section class="sheet">
      <div class="grab"><button type="button" class="handle" aria-label="Expandir ou recolher o painel" aria-expanded="false"><span></span></button></div>
      <div class="sheet-head">
        <div class="title-row">${icon3d(WHO_ICON[trip.who] || 'suitcase')}<div class="title-text"><h1>Ubatuba</h1>
        <p class="muted">${esc(shortDate(trip.dates[0]))} a ${esc(shortDate(trip.dates.at(-1)))} · ${esc(WHO[trip.who] || '')} · ${esc(trip.dayStart)}–${esc(trip.dayEnd)}</p></div></div>
        <div class="tabs" role="tablist"><i class="indicator" aria-hidden="true"></i>${[null, ...trip.dates.map((_, i) => i)].map((t) => `<button type="button" role="tab" class="tab" data-tab="${t ?? ''}" aria-selected="false" ${t !== null ? `style="--pin:${DAY_COLORS[t % DAY_COLORS.length]}"` : ''}>${t === null ? 'Visão geral' : `Dia ${t + 1}`}</button>`).join('')}</div>
      </div>
      <div class="sheet-body" id="body"></div>
      <div class="sheet-foot"><button type="button" class="btn primary block" id="plan"></button></div>
    </section>
    <dialog id="add-dialog" class="add" aria-label="Adicionar lugar"></dialog>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const map = createMap($('#map'));
  const layer = L.layerGroup().addTo(map);
  const resize = new ResizeObserver(() => map.invalidateSize());
  resize.observe($('#map'));

  const context = () => makeContext({ places: data.places, matrix: data.matrix, trip });
  const schedules = () => (trip.plan ? trip.plan.days.map((ids) => scheduleDay(ids, context())) : []);
  const inPlan = () => new Set((trip.plan?.days || []).flat());

  const position = attachPosition({
    root, map, container: $('.trip-map'),
    stops: () => schedules().filter((_, i) => tab === null || i === tab)
      .flatMap((s) => s.items.map((i) => ({ place: data.byId.get(i.id), end: i.end }))).filter((s) => s.place),
    day: () => {
      if (tab === null) return null;
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
      return { today: trip.dates[tab] === todaySP(), now: toMin(time) };
    },
  });

  function showPlace(place, day = null) {
    const item = day === null ? null : schedules()[day]?.items.find((x) => x.id === place.id);
    openPlace(root, place, { trip, visit: item ? { weather: weather.byDate[trip.dates[day]], start: item.start, end: item.end } : null });
    position.paint();
  }

  function drawMap() {
    const days = schedules().map((s) => ({ km: s.km, stops: s.items.map((i) => data.byId.get(i.id)).filter(Boolean) }));
    drawTrip(map, layer, {
      days, selected: tab, lodging: trip.lodging, onSelect: showPlace,
      extra: Object.keys(trip.swipes).filter((k) => trip.swipes[k] !== 'dislike').map((k) => data.byId.get(k)).filter(Boolean),
    });
  }

  function weatherBlock(date) {
    const w = weather.byDate[date];
    if (!w) return `<span class="w-empty">${icon3d('thermometer')}${weather.loading ? 'Carregando…' : 'Clima indisponível'}</span>`;
    const [, label] = describeCode(w.code);
    const rain = w.kind === 'forecast'
      ? `chuva ${w.rainProb ?? '–'}% · ${w.rainMm ?? '–'} mm`
      : `chuva média ${w.rainMm} mm · choveu em ${w.rainyYears} de ${plural(w.years, 'ano', 'anos')}`;
    return `${icon3d(weatherIcon(w), 'w-icon')}<span class="w-temp"><b>${Math.round(w.tmax)}°</b> ${w.tmin === null ? '' : `${Math.round(w.tmin)}°`}</span>
      <span class="w-info">${label ? `${esc(label)} · ` : ''}${rain}${w.sunrise ? ` · sol ${esc(w.sunrise)}–${esc(w.sunset)}` : ''}</span>
      ${w.kind === 'historical' ? '<em class="tag">Média histórica, não é previsão</em>' : ''}
      ${w.stale ? `<em class="tag warn">Clima indisponível agora. Valor salvo em ${esc(when(w.fetchedAt))}</em>` : ''}`;
  }

  function overview() {
    const sched = schedules();
    const places = [...inPlan()].length;
    const km = sched.reduce((s, d) => s + d.km, 0);
    const picked = Object.values(trip.swipes).filter((v) => v === 'like' || v === 'super').length;
    const judged = Object.keys(trip.swipes).filter((k) => data.byId.has(k)).length;
    const peek = rankDeck(data.places, trip).filter((p) => !trip.swipes[p.id] && p.photo).slice(0, 3);
    return `
      <a class="card discover" href="#/trip/${esc(trip.id)}/swipe">
        <span class="fan" aria-hidden="true">${peek.length === 3 ? peek.map((p) => thumb(p, 'fan-card')).join('') : icon3d('compass', 'hero-icon')}</span>
        <span class="discover-text"><strong>Descobrir lugares</strong><small>${picked ? `${plural(picked, 'escolhido', 'escolhidos')}. Continue deslizando.` : 'Deslize e diga o que você quer ver.'}</small></span><span class="chevron" aria-hidden="true">›</span></a>
      ${judged ? `<button type="button" class="btn ghost block my-picks" data-picks>${icon3d('heart')}Minhas escolhas (${judged})</button>` : ''}
      <button type="button" class="btn ghost block my-picks" data-family>${icon3d('familia-grupo')}${trip.family?.length ? `Família: ${plural(matches(trip, data.places).filter((m) => m.everyone).length, 'match', 'matches')}` : 'Juntar lista da família'}</button>
      ${unplacedBlock()}
      <div class="stats">
        <div class="card">${icon3d('pin')}<strong>${places}</strong><small>${places === 1 ? 'lugar' : 'lugares'} no roteiro</small></div>
        <div class="card">${icon3d('car')}<strong>${Math.round(km)} km</strong><small>de carro (estimativa)</small></div>
      </div>
      <button type="button" class="btn ghost block share-trip" data-share>${icon3d('sparkles')}Compartilhar roteiro</button>
      <h2>Clima</h2>
      <ul class="weather">${trip.dates.map((d) => `<li class="card"><strong>${esc(longDate(d))}</strong>${weatherBlock(d)}</li>`).join('')}</ul>
      ${!weather.loading && weather.failed ? '<p class="muted">Clima indisponível para parte das datas. <button type="button" class="btn ghost" data-retry>Tentar de novo</button></p>' : ''}
      <p class="muted small">Fonte do clima: Open-Meteo.</p>
      <p class="offline-status" role="status">${esc(offline)}</p>`;
  }

  function unplacedBlock() {
    const here = inPlan();
    const list = (trip.plan?.unplaced || []).filter((u) => !here.has(u.id) && data.byId.has(u.id));
    if (!list.length) return '';
    return `<div class="card warn-card" role="alert"><strong>Imperdíveis que não couberam</strong>
      <ul>${list.map((u) => `<li>${nameHtml(data.byId.get(u.id))} <small>(${u.reason === 'horario' ? 'não cabe no horário do dia' : 'dias já cheios'})</small></li>`).join('')}</ul>
      <small>Use “+” em um dia para forçar a inclusão.</small></div>`;
  }

  function dayView(i) {
    const date = trip.dates[i];
    const head = `<div class="day-head" style="--pin:${DAY_COLORS[i % DAY_COLORS.length]}">
      <h2>Dia ${i + 1} · ${esc(longDate(date))}</h2><div class="day-weather">${weatherBlock(date)}</div></div>`;
    if (!trip.plan) return `${head}<div class="card empty">${icon3d('map', 'hero-icon')}<p>Toque em “Gerar roteiro” para montar este dia.</p></div>`;
    const sched = scheduleDay(trip.plan.days[i], context());
    const count = trip.plan.days[i].length;
    let order = -1;
    const items = sched.items.map((item) => {
      const place = data.byId.get(item.id);
      const drive = item.travelMin > 0
        ? `<li class="drive">${icon3d('car')}<span>${Math.round(item.travelKm)} km · ${fmtDur(item.travelMin)} (estimativa)${place && item.from ? ` · <a href="${esc(mapsUrl([item.from, place]))}" target="_blank" rel="noopener noreferrer">trecho</a>` : ''}</span></li>` : '';
      const time = `<div class="time">${toHHMM(item.start)}<small>${toHHMM(item.end)}</small></div>`;
      if (item.type === 'lunch') {
        return `${drive}<li class="stop lunch">${time}<div class="card">${icon3d('comida', 'lunch-icon')}<strong>${place ? `Almoço: ${nameHtml(place)}` : 'Pausa para almoço'}</strong>${place && ['like', 'super'].includes(trip.swipes[place.id]) ? '<p class="reason">Você marcou que quer ir</p>' : ''}${place ? `<p class="small">${esc(place.desc)}</p>${quick(place)}` : ''}</div></li>`;
      }
      order += 1;
      const c = categoryOf(place);
      const reason = reasonFor(place.id, { place, trip, weather: weather.byDate[date], suggested: trip.plan.suggested?.includes(place.id), pinned: place.id in trip.pins });
      const warns = [
        item.late ? 'Passa do horário de término do dia' : '',
        item.offPeriod ? 'Melhor visitar pela manhã' : '',
        place.access !== 'carro' && ACCESS[place.access] ? `Acesso ${ACCESS[place.access].toLowerCase()}: o carro vai só até o ponto de saída` : '',
        needsDryDay(place) && isRainy(weather.byDate[date]) ? 'Chance de chuva: confirme as condições antes de ir' : '',
      ].filter(Boolean);
      return `${drive}<li class="stop">${time}<div class="card">
        ${safeImg(place.photo?.src) ? `<button type="button" class="banner-open" data-info="${esc(place.id)}" aria-label="Detalhes de ${esc(shortName(place.name))}">${thumb(place, 'banner')}</button>` : ''}
        <div class="stop-main">${safeImg(place.photo?.src) ? '' : thumb(place)}<div><strong>${order + 1}. ${nameHtml(place)}</strong> ${ratingBadge(place)}<br><small class="cat">${icon3d(c.icon)}${esc(c.label)} · ${esc(REGION[place.region] || '')}</small></div></div>
        <p class="small">${esc(place.desc)}</p>
        ${place.tip ? `<p class="small muted">Dica: ${esc(place.tip)}</p>` : ''}
        ${reason ? `<p class="reason">${esc(reason)}</p>` : ''}
        ${warns.map((w) => `<p class="tag warn">${esc(w)}</p>`).join('')}
        <p class="dist" data-dist="${esc(place.id)}"></p>
        ${quick(place)}
        ${editing ? `<div class="edit">
          <button type="button" class="icon-btn" data-up="${order}" ${order === 0 ? 'disabled' : ''} aria-label="Subir ${esc(shortName(place.name))}">↑</button>
          <button type="button" class="icon-btn" data-down="${order}" ${order === count - 1 ? 'disabled' : ''} aria-label="Descer ${esc(shortName(place.name))}">↓</button>
          <select data-move="${order}" aria-label="Mover ${esc(shortName(place.name))} para outro dia" ${trip.dates.length < 2 ? 'disabled' : ''}>
            ${trip.dates.map((d, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>Dia ${k + 1}</option>`).join('')}</select>
          <button type="button" class="icon-btn" data-remove="${order}" aria-label="Remover ${esc(shortName(place.name))}">✕</button>
        </div>` : ''}</div></li>`;
    }).join('');
    const stops = sched.items.map((x) => data.byId.get(x.id)).filter(Boolean);
    const route = trip.lodging && stops.length ? [trip.lodging, ...stops] : stops;
    return `${head}
      ${count ? `<div class="edit-bar"><button type="button" class="btn ghost small-btn" data-editmode aria-pressed="${editing}">${editing ? '✓ Concluir edição' : '✎ Editar'}</button></div>` : ''}
      ${items ? `<ol class="timeline">${items}</ol>` : `<div class="card empty">${icon3d('relax', 'hero-icon')}<p>Dia livre. Adicione um lugar se quiser.</p></div>`}
      <button type="button" class="btn secondary block" data-add="${i}">+ Adicionar lugar</button>
      ${stops.length ? `<a class="btn ghost block" href="${esc(mapsUrl(route))}" target="_blank" rel="noopener noreferrer">Abrir rota no Google Maps</a>
        ${route.length > 5 ? '<p class="muted small">No celular o Google Maps pode aceitar menos paradas; use os links “trecho”.</p>' : ''}` : ''}`;
  }

  function moveIndicator() {
    const tabs = [...root.querySelectorAll('.tab')];
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === String(tab ?? ''))));
    const on = tabs.find((b) => b.getAttribute('aria-selected') === 'true');
    const bar = $('.indicator');
    bar.style.transform = `translateX(${on.offsetLeft}px) scaleX(${on.offsetWidth / 100})`;
    bar.style.background = tab === null ? '' : DAY_COLORS[tab % DAY_COLORS.length];
    const strip = $('.tabs');
    if (on.offsetLeft < strip.scrollLeft || on.offsetLeft + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = on.offsetLeft - 16;
  }

  function draw({ keepScroll = true, redrawMap = true } = {}) {
    const body = $('#body');
    const top = keepScroll ? body.scrollTop : 0;
    if (tab !== null && tab >= trip.dates.length) tab = null;
    selectedTab.set(id, tab);
    moveIndicator();
    body.innerHTML = tab === null ? overview() : dayView(tab);
    body.scrollTop = top;
    hideBrokenImages(body);
    $('#plan').innerHTML = trip.plan ? `${icon3d('sparkles')}Refazer roteiro` : 'Gerar roteiro';
    if (redrawMap) drawMap();
    position.paint();
  }

  async function loadWeather(force = false) {
    weather = { ...weather, loading: true };
    const result = await getWeather(trip.dates, { force });
    weather = { ...result, loading: false };
    if (alive) draw({ redrawMap: false });
  }

  async function generate() {
    // Days, additions and removals survive a new plan; only a hand-made order would be lost.
    if (trip.plan && trip.reordered && !confirm('Refazer o roteiro muda a ordem das paradas que você ajustou. Continuar?')) return;
    const button = $('#plan');
    button.disabled = true;
    button.textContent = 'Montando…';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('.trip').insertAdjacentHTML('beforeend', `<div class="generating" role="status"><div class="orbit">${['praia', 'passeio', 'trilha', 'cachoeira'].map((n) => icon3d(n)).join('')}${icon3d('compass', 'core')}</div><p>Montando seu roteiro…</p></div>`);
    await Promise.all([loadWeather(), new Promise((r) => setTimeout(r, calm ? 0 : 1100))]);
    if (!alive) return;
    $('.generating')?.remove();
    haptic(25);
    const result = planTrip({ places: data.places, matrix: data.matrix, trip, weather: weather.byDate });
    trip.plan = { days: result.days, suggested: result.suggested, unplaced: result.unplaced };
    trip.reordered = false;
    persist();
    button.disabled = false;
    draw({ keepScroll: false });
  }

  function commit() { persist(); draw(); }

  function edit(i, mutate) {
    const ids = trip.plan.days[i].filter((x) => data.byId.has(x));
    mutate(ids);
    trip.plan.days[i] = ids;
    commit();
  }

  function openAdd(i) {
    const dialog = $('#add-dialog');
    const here = inPlan();
    const options = data.places.filter((p) => !here.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    dialog.innerHTML = `<div class="dialog-head"><h2>Adicionar ao Dia ${i + 1}</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button></div>
      <input type="search" placeholder="Buscar pelo nome" aria-label="Buscar pelo nome">
      ${chipsHtml()}
      <p class="muted none" role="status" hidden>Nenhum lugar com esse filtro.</p>
      <ul>${options.map((p) => `<li data-id="${esc(p.id)}"><button type="button" data-pick="${esc(p.id)}">
        ${thumb(p)}<span><strong>${nameHtml(p)}</strong><br><small>${esc(categoryOf(p).label)} · ${esc(REGION[p.region] || '')}</small></span></button></li>`).join('')}</ul>`;
    hideBrokenImages(dialog);
    let chosen = [];
    const narrow = () => {
      const q = plain(dialog.querySelector('input').value);
      const found = options.filter((p) => plain(p.name).includes(q));
      const shown = new Set(found.filter((p) => matchesFilter(p, chosen)).map((p) => p.id));
      dialog.querySelectorAll('li').forEach((li) => { li.hidden = !shown.has(li.dataset.id); });
      dialog.querySelector('.none').hidden = shown.size > 0;
      paintChips(dialog, chosen, countByFilter(found), 'para adicionar');
    };
    dialog.querySelector('input').addEventListener('input', narrow);
    narrow();
    dialog.onclick = (e) => {
      if (e.target.closest('[data-close]')) return closeLayer();
      const chip = e.target.closest('[data-filter]')?.dataset.filter;
      if (chip) { chosen = toggleFilter(chosen, chip); return narrow(); }
      const pick = e.target.closest('[data-pick]')?.dataset.pick;
      if (!pick) return undefined;
      closeLayer();
      trip.pins[pick] = i;
      trip.removed = trip.removed.filter((x) => x !== pick);
      if (trip.swipes[pick] === 'dislike') delete trip.swipes[pick];
      return edit(i, (ids) => ids.push(pick));
    };
    dialog.showModal();
    openLayer(() => dialog.close());
    dialog.oncancel = (e) => { e.preventDefault(); closeLayer(); };
  }

  // Drag the header to open or close the sheet; only transforms move while dragging.
  let pull = null;
  const sheet = $('.sheet');
  const grab = $('.grab');
  const setExpanded = (want) => {
    const open = $('.trip').classList.contains('expanded');
    if (want === open) return;
    const apply = (v) => { $('.trip').classList.toggle('expanded', v); $('.handle').setAttribute('aria-expanded', String(v)); };
    if (want) { apply(true); openLayer(() => apply(false)); } else closeLayer();
  };
  grab.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    pull = { y: e.clientY, dy: 0, id: e.pointerId };
    grab.setPointerCapture(e.pointerId);
    sheet.classList.add('pulling');
  });
  grab.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    pull.dy = e.clientY - pull.y;
    const open = $('.trip').classList.contains('expanded');
    sheet.style.transform = `translateY(${open ? Math.max(-20, pull.dy) : Math.min(20, pull.dy)}px)`;
  });
  const drop = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const { dy } = pull;
    pull = null;
    sheet.classList.remove('pulling');
    sheet.style.transform = '';
    const open = $('.trip').classList.contains('expanded');
    if (e.type === 'pointerup') setExpanded(Math.abs(dy) < 6 ? !open : dy < -30 ? true : dy > 30 ? false : open);
  };
  grab.addEventListener('pointerup', drop);
  grab.addEventListener('pointercancel', drop);

  $('.trip').addEventListener('click', (e) => {
    if (e.target.closest('[data-family]')) { openFamily(root, trip, () => draw()); return; }
    if (e.target.closest('[data-picks]')) { openPicks(root, trip, data.places, () => draw()); return; }
    const t = e.target.closest('button');
    if (!t || t.closest('dialog')) return;
    if (t.classList.contains('handle')) {
      if (e.detail === 0) setExpanded(!$('.trip').classList.contains('expanded')); // keyboard; taps use the drag code
    } else if (t.dataset.tab !== undefined) {
      tab = t.dataset.tab === '' ? null : Number(t.dataset.tab);
      editing = false;
      draw({ keepScroll: false });
    } else if (t.dataset.info !== undefined) showPlace(data.byId.get(t.dataset.info), tab);
    else if (t.dataset.share !== undefined) openShare(root, trip);
    else if (t.dataset.editmode !== undefined) { editing = !editing; draw({ redrawMap: false }); }
    else if (t.id === 'plan') generate();
    else if (t.dataset.retry !== undefined) loadWeather(true);
    else if (t.dataset.add !== undefined) openAdd(Number(t.dataset.add));
    else if (t.dataset.up !== undefined || t.dataset.down !== undefined) {
      const k = Number(t.dataset.up ?? t.dataset.down);
      const to = t.dataset.up !== undefined ? k - 1 : k + 1;
      trip.reordered = true;
      edit(tab, (ids) => {
        trip.pins[ids[k]] = tab;
        [ids[k], ids[to]] = [ids[to], ids[k]];
      });
    } else if (t.dataset.remove !== undefined) {
      edit(tab, (ids) => {
        const [gone] = ids.splice(Number(t.dataset.remove), 1);
        delete trip.pins[gone];
        trip.removed.push(gone);
      });
    }
  });
  $('#body').addEventListener('change', (e) => {
    if (e.target.dataset.move === undefined) return;
    const to = Number(e.target.value);
    const k = Number(e.target.dataset.move);
    edit(tab, (ids) => {
      const [moved] = ids.splice(k, 1);
      trip.pins[moved] = to;
      trip.plan.days[to].push(moved);
    });
  });

  draw();
  loadWeather();
  offlineStatus(data.places).then((text) => {
    offline = text;
    if (alive && tab === null) draw({ redrawMap: false });
  });

  return () => { alive = false; position.destroy(); resize.disconnect(); map.remove(); };
}
