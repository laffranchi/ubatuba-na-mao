/* global L */
import { REGION, REGION_POINT, WHO } from '../catalog.js';
import { WHO_ICON, icon3d } from '../icons.js';
import { createMap } from '../map.js';
import { goReplace } from '../nav.js';
import { INTEREST_LABEL } from '../planner.js';
import { addTrip } from '../store.js';
import { MONTHS, WEEKDAYS, addDays, dateRange, diffDays, esc, parseYmd, plural, shortDate, todaySP, toMin, weekday, ymd } from '../util.js';
import { topbar } from './common.js';

const BOUNDS = { latMin: -23.65, latMax: -23.15, lngMin: -45.35, lngMax: -44.7 };
const MAX_DAYS = 10;

export function renderCreate(root) {
  const today = todaySP();
  const maxDate = addDays(today, 364);
  const [ty, tm] = parseYmd(today);
  const state = { from: null, to: null, month: { y: ty, m: tm }, dayStart: '09:00', dayEnd: '18:00', who: null, interests: new Set(), lodging: null, step: 1 };
  let map = null;
  let marker = null;

  const chips = (name, entries, type, icons) => `<div class="chips${icons ? ' tiles' : ''}">${Object.entries(entries).map(([v, label]) => `
    <label class="chip"><input type="${type}" name="${name}" value="${v}"><span>${icons ? icon3d(icons(v)) : ''}${esc(label)}</span></label>`).join('')}</div>`;
  const STEP_ICON = ['calendar', 'casal', 'sparkles', 'house'];
  const step = (n, title, body) => `<section class="card step" data-step="${n}">
    <button type="button" class="step-head" aria-expanded="false" data-open="${n}">${icon3d(STEP_ICON[n - 1], 'step-icon')}<span>${title}</span><small data-summary="${n}"></small></button>
    <div class="step-body" hidden>${body}${n < 4 ? `<button type="button" class="btn secondary block" data-next="${n + 1}">Continuar</button>` : ''}</div>
  </section>`;

  root.innerHTML = `${topbar('Criar viagem')}
    <main class="page">
      <p class="destination">${icon3d('pin')}<span>Destino: <strong>Ubatuba, SP</strong></span></p>
      ${step(1, 'Quando', `<div id="cal"></div>
        <div class="row">
          <label>Começo do dia <input type="time" id="day-start" value="09:00"></label>
          <label>Fim do dia <input type="time" id="day-end" value="18:00"></label>
        </div>`)}
      ${step(2, 'Quem vai', chips('who', WHO, 'radio', (v) => WHO_ICON[v]))}
      ${step(3, 'Interesses', chips('interest', Object.fromEntries(Object.entries(INTEREST_LABEL).map(([k, v]) => [k, v[0].toUpperCase() + v.slice(1)])), 'checkbox', (v) => v))}
      ${step(4, 'Onde vai ficar (opcional)', `<p class="muted">Escolha uma região ou toque no mapa.</p>
        ${chips('region', REGION, 'radio')}
        <div id="pick-map" class="pick-map" role="application" aria-label="Toque para marcar a hospedagem"></div>
        <button type="button" class="btn ghost" id="clear-lodging">Sem hospedagem definida</button>`)}
      <p class="error" id="form-error" role="alert"></p>
      <button type="button" class="btn primary block" id="save">Salvar viagem</button>
    </main>`;

  const $ = (s) => root.querySelector(s);

  function calendar() {
    const { y, m } = state.month;
    const first = ymd(y, m, 1);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const prevOk = ymd(y, m, 1) > ymd(ty, tm, 1);
    const nextOk = ymd(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, 1) <= maxDate;
    const cells = Array.from({ length: weekday(first) }, () => '<span></span>');
    for (let d = 1; d <= days; d += 1) {
      const date = ymd(y, m, d);
      const tooLong = state.from && !state.to && date >= state.from && diffDays(state.from, date) >= MAX_DAYS;
      const disabled = date < today || date > maxDate || tooLong;
      const inRange = state.from && date >= state.from && date <= (state.to || state.from);
      cells.push(`<button type="button" class="day${inRange ? ' on' : ''}" data-date="${date}" ${disabled ? 'disabled' : ''} aria-pressed="${Boolean(inRange)}">${d}</button>`);
    }
    $('#cal').innerHTML = `
      <div class="cal-head">
        <button type="button" class="icon-btn" data-month="-1" aria-label="Mês anterior" ${prevOk ? '' : 'disabled'}>‹</button>
        <strong>${MONTHS[m - 1]} ${y}</strong>
        <button type="button" class="icon-btn" data-month="1" aria-label="Próximo mês" ${nextOk ? '' : 'disabled'}>›</button>
      </div>
      <div class="cal-grid">${WEEKDAYS.map((w) => `<span class="wd">${w}</span>`).join('')}${cells.join('')}</div>
      <p class="muted" aria-live="polite">${state.from ? `${shortDate(state.from)} a ${shortDate(state.to || state.from)} · ${plural(diffDays(state.from, state.to || state.from) + 1, 'dia', 'dias')}` : 'Toque no primeiro e no último dia (até 10 dias).'}</p>`;
    summaries();
  }

  function summaries() {
    const set = (n, text) => { $(`[data-summary="${n}"]`).textContent = text; };
    set(1, state.from ? `${shortDate(state.from)}–${shortDate(state.to || state.from)}` : '');
    set(2, state.who ? WHO[state.who] : '');
    set(3, state.interests.size ? plural(state.interests.size, 'escolhido', 'escolhidos') : '');
    set(4, state.lodging ? (state.lodging.region ? REGION[state.lodging.region] : 'Ponto no mapa') : '');
  }

  function openStep(n) {
    state.step = n;
    root.querySelectorAll('.step').forEach((s) => {
      const open = Number(s.dataset.step) === n;
      s.querySelector('.step-body').hidden = !open;
      s.querySelector('.step-head').setAttribute('aria-expanded', String(open));
    });
    if (n === 4) {
      if (!map) {
        map = createMap($('#pick-map'), { zoom: 10 });
        map.on('click', (e) => {
          const { lat, lng } = e.latlng;
          if (lat < BOUNDS.latMin || lat > BOUNDS.latMax || lng < BOUNDS.lngMin || lng > BOUNDS.lngMax) {
            $('#form-error').textContent = 'Marque um ponto dentro de Ubatuba.';
            return;
          }
          setLodging({ lat, lng, region: null });
          root.querySelectorAll('[name="region"]').forEach((i) => { i.checked = false; });
        });
      }
      map.invalidateSize();
    }
  }

  function setLodging(value) {
    state.lodging = value;
    $('#form-error').textContent = '';
    marker?.remove();
    marker = null;
    if (value && map) {
      marker = L.circleMarker([value.lat, value.lng], { radius: 10, color: '#e2683c', fillOpacity: 0.8 }).addTo(map);
      map.panTo([value.lat, value.lng], { animate: false });
    }
    summaries();
  }

  root.querySelector('main').addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.open) openStep(state.step === Number(t.dataset.open) ? 0 : Number(t.dataset.open));
    else if (t.dataset.next) openStep(Number(t.dataset.next));
    else if (t.dataset.month) {
      let { y, m } = state.month;
      m += Number(t.dataset.month);
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      state.month = { y, m };
      calendar();
    } else if (t.dataset.date) {
      const d = t.dataset.date;
      if (!state.from || state.to || d < state.from) { state.from = d; state.to = null; }
      else state.to = d;
      calendar();
      $(`[data-date="${d}"]`)?.focus();
    } else if (t.id === 'clear-lodging') {
      root.querySelectorAll('[name="region"]').forEach((i) => { i.checked = false; });
      setLodging(null);
    } else if (t.id === 'save') save();
  });

  root.querySelector('main').addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'who') state.who = t.value;
    else if (t.name === 'interest') state.interests[t.checked ? 'add' : 'delete'](t.value);
    else if (t.name === 'region') setLodging({ ...REGION_POINT[t.value], region: t.value });
    else if (t.id === 'day-start') state.dayStart = t.value;
    else if (t.id === 'day-end') state.dayEnd = t.value;
    summaries();
  });

  function save() {
    const fail = (msg, n) => { openStep(n); $('#form-error').textContent = msg; };
    if (!state.from) return fail('Escolha as datas da viagem.', 1);
    if (!state.dayStart || !state.dayEnd || toMin(state.dayEnd) - toMin(state.dayStart) < 120) return fail('O dia precisa ter pelo menos 2 horas.', 1);
    if (!state.who) return fail('Diga quem vai.', 2);
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const ok = addTrip({
      id, dates: dateRange(state.from, state.to || state.from), dayStart: state.dayStart, dayEnd: state.dayEnd,
      who: state.who, interests: [...state.interests], lodging: state.lodging,
      swipes: {}, pins: {}, removed: [], plan: null,
    });
    if (!ok) alert('Não foi possível salvar neste navegador. A viagem vale só enquanto a página estiver aberta.');
    goReplace(`#/trip/${id}`);
  }

  calendar();
  openStep(1);
  return () => map?.remove();
}
