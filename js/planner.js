// Pure, deterministic itinerary planner. No DOM, no clock, no randomness.
import { familyScore, familyWants, wantsText } from './family.js';
import { haversineKm, toMin } from './util.js';

export const LUNCH_MIN = 60;
export const LUNCH_RADIUS_KM = 6;
const TARGET_PER_DAY = 3;
const EARLIEST = { tarde: 12 * 60, noite: 17 * 60 };
const MORNING_LIMIT = 12 * 60;
export const INTEREST_LABEL = { natureza: 'natureza', cultura: 'cultura', comida: 'comida', aventura: 'aventura', relax: 'relax', familia: 'família' };

export const isIndoor = (p) => Boolean(p.indoor) || p.category === 'cultura';
// Boat outings and trails depend on dry weather.
export const needsDryDay = (p) => p.access === 'barco' || p.access === 'trilha' || p.category === 'trilha';
export const isRainy = (w) => Boolean(w) && ((w.rainProb ?? 0) >= 60 || (w.rainMm ?? 0) >= 8);

/** Lookup of driving estimate between two points, with fallback when the matrix has no value. */
export function makeTravel(matrix) {
  const index = new Map((matrix?.ids || []).map((id, i) => [id, i]));
  return (a, b) => {
    if (!a || !b || (a.id && a.id === b.id)) return { km: 0, min: 0 };
    const i = index.get(a.id);
    const j = index.get(b.id);
    let km = i !== undefined && j !== undefined ? matrix.km?.[i]?.[j] : null;
    let min = i !== undefined && j !== undefined ? matrix.min?.[i]?.[j] : null;
    if (!Number.isFinite(km)) km = haversineKm(a, b) * 1.4;
    if (!Number.isFinite(min)) min = (km / 35) * 60;
    return { km, min: Math.round(min) };
  };
}

export function interestScore(place, trip) {
  const tags = place.interests || [];
  let score = familyScore(trip, place.id) + 3 * (trip.interests || []).filter((i) => tags.includes(i)).length;
  const has = (t) => tags.includes(t);
  if (trip.who === 'familia') score += (has('familia') ? 3 : 0) - (place.category === 'trilha' || has('aventura') ? 2 : 0);
  if (trip.who === 'casal') score += (has('relax') ? 2 : 0) + (place.category === 'mirante' ? 1 : 0);
  if (trip.who === 'amigos') score += has('aventura') ? 2 : 0;
  if (trip.who === 'sozinho') score += (has('cultura') ? 1 : 0) + (has('natureza') ? 1 : 0);
  return score;
}

export const rankDeck = (places, trip) => places
  .filter((p) => p.category !== 'comida')
  .sort((a, b) => interestScore(b, trip) - interestScore(a, trip) || a.id.localeCompare(b.id));

export function makeContext({ places, matrix, trip }) {
  return {
    byId: new Map(places.map((p) => [p.id, p])),
    restaurants: places.filter((p) => p.category === 'comida').sort((a, b) => a.id.localeCompare(b.id)),
    travel: makeTravel(matrix),
    start: toMin(trip.dayStart),
    end: toMin(trip.dayEnd),
    lodging: trip.lodging ? { lat: trip.lodging.lat, lng: trip.lodging.lng } : null,
    swipes: trip.swipes || {},
    family: trip.family || [],
  };
}

const roundUp = (m) => Math.ceil(m / 5) * 5;

/** Timeline for one day, keeping the given order. Lunch is added around midday. */
export function scheduleDay(ids, ctx) {
  const stops = ids.map((id) => ctx.byId.get(id)).filter(Boolean);
  const items = [];
  let t = ctx.start;
  let here = ctx.lodging;
  let km = 0;
  let driveMin = 0;
  let waitMin = 0;
  let periodIssues = 0;
  let lunched = stops.some((p) => p.category === 'comida');

  const leg = (to) => (here ? ctx.travel(here, to) : { km: 0, min: 0 });

  const liked = (r) => ({ super: 3, like: 2, maybe: 1 }[ctx.swipes[r.id]] || (familyWants({ family: ctx.family }, r.id).length ? 1 : 0));

  const addLunch = () => {
    const used = new Set(ids);
    const near = here ? ctx.restaurants
      .filter((r) => !used.has(r.id) && ctx.swipes[r.id] !== 'dislike')
      .map((r) => ({ r, leg: ctx.travel(here, r) }))
      .filter((x) => x.leg.km <= LUNCH_RADIUS_KM)
      .sort((a, b) => liked(b.r) - liked(a.r) || a.leg.km - b.leg.km)[0] : null;
    const trip = near ? near.leg : { km: 0, min: 0 };
    const start = roundUp(Math.max(t + trip.min, 12 * 60));
    if (start + LUNCH_MIN > ctx.end) return;
    items.push({ type: 'lunch', id: near?.r.id ?? null, start, end: start + LUNCH_MIN, travelMin: trip.min, travelKm: trip.km, from: here });
    km += trip.km;
    driveMin += trip.min;
    t = start + LUNCH_MIN;
    if (near) here = near.r;
    lunched = true;
  };

  for (const place of stops) {
    const duration = place.durationMin || 60;
    const earliest = EARLIEST[place.bestPeriod] || 0;
    if (!lunched && t >= 11 * 60 && t <= 14 * 60 && Math.max(t + leg(place).min, earliest) + duration > 13.5 * 60) addLunch();
    const trip = leg(place);
    const arrival = t + trip.min;
    const start = roundUp(Math.max(arrival, earliest));
    const end = start + duration;
    const offPeriod = place.bestPeriod === 'manha' && start >= MORNING_LIMIT;
    if (offPeriod) periodIssues += 1;
    waitMin += start - arrival;
    items.push({ type: 'place', id: place.id, start, end, travelMin: trip.min, travelKm: trip.km, from: here, offPeriod, late: end > ctx.end });
    km += trip.km;
    driveMin += trip.min;
    t = end;
    here = place;
  }
  if (!lunched && stops.length && t >= 11.5 * 60 && t <= 14 * 60) addLunch();

  const endMin = items.length ? items[items.length - 1].end : ctx.start;
  const back = ctx.lodging && stops.length ? ctx.travel(here, ctx.lodging) : { km: 0, min: 0 };
  return { items, endMin, km, driveMin, backMin: back.min, waitMin, periodIssues, overflowMin: Math.max(0, endMin - ctx.end) };
}

const dayCost = (s) => s.driveMin + s.backMin + s.waitMin * 0.5 + s.periodIssues * 1000 + s.overflowMin * 100;

function permutations(list) {
  if (list.length <= 1) return [list];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

function bestOrder(ids, ctx) {
  if (ids.length < 2 || ids.length > 7) return ids;
  let best = ids;
  let bestSchedule = scheduleDay(ids, ctx);
  for (const order of permutations(ids)) {
    const s = scheduleDay(order, ctx);
    // never trade window or period compliance for shorter driving
    if (s.overflowMin <= bestSchedule.overflowMin && s.periodIssues <= bestSchedule.periodIssues && dayCost(s) < dayCost(bestSchedule)) {
      best = order;
      bestSchedule = s;
    }
  }
  return best;
}

// Position along the coast, in km (Ubatuba's shoreline runs roughly south-west to north-east).
const coastPos = (p) => (p.lng + 45.07) * 102 * 0.82 + (p.lat + 23.43) * 111 * 0.57;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** 1-D k-means with deterministic quantile start. */
function clusters(places, k) {
  const sorted = [...places].sort((a, b) => coastPos(a) - coastPos(b) || a.id.localeCompare(b.id));
  const n = Math.min(k, sorted.length);
  if (!n) return [];
  let centers = Array.from({ length: n }, (_, i) => coastPos(sorted[Math.floor(((i + 0.5) * sorted.length) / n)]));
  let groups = [];
  for (let round = 0; round < 20; round += 1) {
    groups = centers.map(() => []);
    for (const p of sorted) {
      let best = 0;
      centers.forEach((c, i) => { if (Math.abs(coastPos(p) - c) < Math.abs(coastPos(p) - centers[best])) best = i; });
      groups[best].push(p);
    }
    centers = groups.map((g, i) => (g.length ? mean(g.map(coastPos)) : centers[i]));
  }
  return groups.map((g, i) => ({ center: centers[i], indoor: g.filter(isIndoor).length }));
}

/**
 * @param trip {dates, dayStart, dayEnd, who, interests, lodging, swipes, pins:{id:dayIndex}, removed:[id]}
 * @param weather {date: {rainProb, rainMm}}
 * @returns {days: string[][], suggested: string[], unplaced: {id, reason}[], leftOut: string[]}
 */
export function planTrip({ places, matrix, trip, weather = {} }) {
  const ctx = makeContext({ places, matrix, trip });
  const n = trip.dates.length;
  const swipes = trip.swipes || {};
  const pins = trip.pins || {};
  const removed = new Set(trip.removed || []);
  const usable = (p) => swipes[p.id] !== 'dislike' && !removed.has(p.id);
  const score = (p) => interestScore(p, trip);
  const byPriority = (a, b) => score(b) - score(a) || a.id.localeCompare(b.id);

  const attractions = places.filter((p) => p.category !== 'comida' && usable(p)).sort(byPriority);
  const supers = attractions.filter((p) => swipes[p.id] === 'super');
  const likes = attractions.filter((p) => swipes[p.id] === 'like');

  const rainy = trip.dates.map((d) => isRainy(weather[d]));
  const mixedWeather = rainy.includes(true) && rainy.includes(false);

  const days = trip.dates.map(() => []);
  const placed = new Set();
  const pinned = Object.keys(pins).sort().filter((id) => pins[id] >= 0 && pins[id] < n && ctx.byId.has(id) && usable(ctx.byId.get(id)));
  for (const id of pinned) { days[pins[id]].push(id); placed.add(id); }
  days.forEach((ids, i) => { days[i] = bestOrder(ids, ctx); });

  // Seed each day with a stretch of coast; rainy days get the stretches with more indoor options.
  const seeds = clusters([...supers, ...likes].length ? [...supers, ...likes] : attractions.slice(0, n * TARGET_PER_DAY), n);
  const dayOrder = [...trip.dates.keys()].sort((a, b) => Number(rainy[b]) - Number(rainy[a]) || a - b);
  const bySeed = mixedWeather ? [...seeds].sort((a, b) => b.indoor - a.indoor || a.center - b.center) : seeds;
  const seedOf = [];
  dayOrder.forEach((day, i) => { seedOf[day] = bySeed[i]?.center ?? null; });
  const center = (i) => (days[i].length ? mean(days[i].map((id) => coastPos(ctx.byId.get(id)))) : seedOf[i]);

  const tryDay = (place, i) => {
    const current = scheduleDay(days[i], ctx);
    let best = null;
    for (let pos = 0; pos <= days[i].length; pos += 1) {
      const ids = [...days[i].slice(0, pos), place.id, ...days[i].slice(pos)];
      const s = scheduleDay(ids, ctx);
      if (s.overflowMin > 0 || s.periodIssues > current.periodIssues) continue;
      const added = s.driveMin + s.backMin + s.waitMin * 0.5 - (current.driveMin + current.backMin + current.waitMin * 0.5);
      if (!best || added < best.added) best = { ids, added };
    }
    return best;
  };

  const insert = (place) => {
    let best = null;
    days.forEach((ids, i) => {
      const option = tryDay(place, i);
      if (!option) return;
      const c = center(i);
      let cost = option.added + (c === null ? 0 : 4 * Math.abs(coastPos(place) - c)) + 25 * ids.length;
      if (mixedWeather && isIndoor(place) !== rainy[i]) cost += rainy[i] ? 500 : 250;
      if (rainy[i] && needsDryDay(place)) cost += 1500;
      if (!best || cost < best.cost) best = { i, ids: option.ids, cost };
    });
    if (!best) return false;
    days[best.i] = best.ids;
    placed.add(place.id);
    return true;
  };

  // Within the same priority, boat and trail outings pick their day first, while dry days still have room.
  const dryFirst = (list) => (mixedWeather ? [...list].sort((a, b) => Number(needsDryDay(b)) - Number(needsDryDay(a))) : list);
  const unplaced = [];
  const leftOut = [];
  for (const p of dryFirst(supers)) {
    if (placed.has(p.id) || insert(p)) continue;
    const alone = scheduleDay([p.id], ctx);
    unplaced.push({ id: p.id, reason: alone.overflowMin > 0 || alone.periodIssues ? 'horario' : 'cheio' });
  }
  for (const p of dryFirst(likes)) if (!placed.has(p.id) && !insert(p)) leftOut.push(p.id);

  const suggested = [];
  // "Maybe" fills what is left of a day, ahead of our own suggestions.
  const maybe = (p) => swipes[p.id] === 'maybe';
  const open = attractions.filter((p) => !swipes[p.id] || maybe(p));
  const count = (i) => days[i].filter((id) => ctx.byId.get(id).category !== 'comida').length;
  const tried = days.map(() => new Set());
  // Round robin so that one day cannot take every good suggestion.
  for (let round = 0; round < TARGET_PER_DAY; round += 1) {
    for (const i of dayOrder) {
      while (count(i) <= round) {
        const c = center(i);
        const rank = (p) => score(p) + (maybe(p) ? 500 : 0)
          - (c === null ? 0 : Math.abs(coastPos(p) - c) / 3)
          + (mixedWeather && isIndoor(p) === rainy[i] ? (rainy[i] ? 100 : 20) : 0)
          - (rainy[i] && needsDryDay(p) ? 1000 : 0);
        const next = open.filter((p) => !placed.has(p.id) && !tried[i].has(p.id))
          .sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id))[0];
        if (!next) break;
        tried[i].add(next.id);
        const option = tryDay(next, i);
        if (!option) continue;
        days[i] = option.ids;
        placed.add(next.id);
        if (!maybe(next)) suggested.push(next.id);
      }
    }
  }

  return { days: days.map((ids) => bestOrder(ids, ctx)), suggested, unplaced, leftOut };
}

export function reasonFor(id, { place, trip, weather, suggested, pinned }) {
  const parts = [];
  if (trip.swipes?.[id] === 'super') parts.push('Você marcou como imperdível');
  else if (trip.swipes?.[id] === 'like') parts.push('Você marcou que quer ir');
  else if (trip.swipes?.[id] === 'maybe') parts.push('Você marcou talvez');
  else if (suggested) parts.push('Sugestão para completar o dia');
  else if (pinned) parts.push('Adicionado por você');
  const fans = familyWants(trip, id);
  if (fans.length) parts.push(wantsText(fans));
  if (isRainy(weather) && isIndoor(place)) parts.push('Boa opção para chuva');
  const match = (trip.interests || []).filter((i) => place.interests?.includes(i)).map((i) => INTEREST_LABEL[i]);
  if (match.length) parts.push(`Combina com ${match.join(' e ')}`);
  return parts.join(' · ');
}
