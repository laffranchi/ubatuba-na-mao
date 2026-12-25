// Open-Meteo forecast, plus a clearly labelled 3-year average for dates beyond its range.
import { addDays, diffDays, todaySP, yearsBefore } from './util.js';

const PLACE = 'latitude=-23.434&longitude=-45.071&timezone=America%2FSao_Paulo';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
export const FORECAST_DAYS = 16;
export const HISTORY_YEARS = 3;
const CACHE_KEY = 'unm.weather';
const FRESH_MS = 60 * 60 * 1000;

export function splitDates(dates, today) {
  const forecast = [];
  const historical = [];
  for (const d of dates) {
    const ahead = diffDays(today, d);
    if (ahead < 0) continue;
    (ahead < FORECAST_DAYS ? forecast : historical).push(d);
  }
  return { forecast, historical };
}

const num = (v) => (Number.isFinite(v) ? v : null);

async function getJson(fetchFn, url) {
  const options = typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(12000) } : {};
  const res = await fetchFn(url, options);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadForecast(fetchFn, dates) {
  const vars = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset';
  const json = await getJson(fetchFn, `${FORECAST}?${PLACE}&daily=${vars}&start_date=${dates[0]}&end_date=${dates.at(-1)}`);
  const d = json.daily;
  const out = {};
  d.time.forEach((date, i) => {
    const tmax = num(d.temperature_2m_max?.[i]);
    if (!dates.includes(date) || tmax === null) return;
    out[date] = {
      kind: 'forecast', code: num(d.weather_code?.[i]), tmax, tmin: num(d.temperature_2m_min?.[i]),
      rainMm: num(d.precipitation_sum?.[i]), rainProb: num(d.precipitation_probability_max?.[i]),
      sunrise: d.sunrise?.[i]?.slice(11, 16) ?? null, sunset: d.sunset?.[i]?.slice(11, 16) ?? null,
    };
  });
  return out;
}

async function loadHistorical(fetchFn, dates, today) {
  const vars = 'temperature_2m_max,temperature_2m_min,precipitation_sum';
  const years = Array.from({ length: HISTORY_YEARS }, (_, i) => i + 1);
  const responses = await Promise.all(years.map(async (back) => {
    const start = yearsBefore(dates[0], back);
    let end = yearsBefore(dates.at(-1), back);
    const limit = addDays(today, -1);
    if (start > limit) return null;
    if (end > limit) end = limit;
    const json = await getJson(fetchFn, `${ARCHIVE}?${PLACE}&daily=${vars}&start_date=${start}&end_date=${end}`);
    return { back, daily: json.daily };
  }));
  const out = {};
  for (const date of dates) {
    const rows = [];
    for (const r of responses) {
      if (!r) continue;
      const i = r.daily.time.indexOf(yearsBefore(date, r.back));
      if (i < 0) continue;
      const row = [r.daily.temperature_2m_max[i], r.daily.temperature_2m_min[i], r.daily.precipitation_sum[i]];
      if (row.every(Number.isFinite)) rows.push(row);
    }
    if (!rows.length) continue;
    const avg = (k) => Math.round((rows.reduce((s, row) => s + row[k], 0) / rows.length) * 10) / 10;
    out[date] = {
      kind: 'historical', code: null, tmax: avg(0), tmin: avg(1), rainMm: avg(2), rainProb: null,
      sunrise: null, sunset: null, years: rows.length, rainyYears: rows.filter((row) => row[2] >= 1).length,
    };
  }
  return out;
}

const readCache = (storage) => {
  try { return JSON.parse(storage?.getItem(CACHE_KEY)) || {}; } catch { return {}; }
};

/** @returns {byDate, failed} where each entry has fetchedAt (ms) and stale=true if it came from cache after a failure. */
export async function getWeather(dates, { fetchFn = globalThis.fetch, storage = globalThis.localStorage, now = new Date(), force = false } = {}) {
  const today = todaySP(now);
  const cache = readCache(storage);
  const byDate = {};
  let failed = false;
  const { forecast, historical } = splitDates(dates, today);

  for (const [kind, list, load] of [['forecast', forecast, loadForecast], ['historical', historical, loadHistorical]]) {
    if (!list.length) continue;
    const fresh = !force && list.every((d) => cache[d]?.kind === kind && now.getTime() - cache[d].fetchedAt < FRESH_MS);
    if (!fresh) {
      try {
        const data = await load(fetchFn, list, today);
        for (const [d, v] of Object.entries(data)) cache[d] = { ...v, fetchedAt: now.getTime() };
        for (const d of list) {
          if (data[d]) byDate[d] = cache[d];
          else { failed = true; if (cache[d]) byDate[d] = { ...cache[d], stale: true }; }
        }
        continue;
      } catch {
        failed = true;
        for (const d of list) if (cache[d]) byDate[d] = { ...cache[d], stale: true };
        continue;
      }
    }
    for (const d of list) byDate[d] = cache[d];
  }
  // Past dates: show only what was saved before.
  for (const d of dates) if (!byDate[d] && diffDays(today, d) < 0 && cache[d]) byDate[d] = { ...cache[d], stale: true };
  try { storage?.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* storage full or blocked */ }
  return { byDate, failed };
}

export function describeCode(code) {
  if (code === null || code === undefined) return ['🌤️', ''];
  if (code === 0) return ['☀️', 'Céu limpo'];
  if (code <= 2) return ['🌤️', 'Parcialmente nublado'];
  if (code === 3) return ['☁️', 'Nublado'];
  if (code <= 48) return ['🌫️', 'Neblina'];
  if (code <= 57) return ['🌦️', 'Garoa'];
  if (code <= 67) return ['🌧️', 'Chuva'];
  if (code <= 77) return ['❄️', 'Neve'];
  if (code <= 82) return ['🌧️', 'Pancadas de chuva'];
  return ['⛈️', 'Temporal'];
}
