// Pure helpers. Dates are always local 'YYYY-MM-DD' strings; arithmetic goes through Date.UTC.
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parseYmd = (s) => s.split('-').map(Number);
const toUtc = (s) => { const [y, m, d] = parseYmd(s); return Date.UTC(y, m - 1, d); };
export const fromUtc = (ms) => { const t = new Date(ms); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
export const addDays = (s, n) => fromUtc(toUtc(s) + n * 86400000);
export const diffDays = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
export const weekday = (s) => new Date(toUtc(s)).getUTCDay();
export const dateRange = (a, b) => Array.from({ length: diffDays(a, b) + 1 }, (_, i) => addDays(a, i));

/** Today's date in Ubatuba, whatever the device time zone. */
export function todaySP(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Same month/day, `years` earlier (29 Feb becomes 28 Feb when needed). */
export function yearsBefore(s, years) {
  const [y, m, d] = parseYmd(s);
  const last = new Date(Date.UTC(y - years, m, 0)).getUTCDate();
  return ymd(y - years, m, Math.min(d, last));
}

export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const shortDate = (s) => { const [, m, d] = parseYmd(s); return `${pad(d)}/${pad(m)}`; };
export const longDate = (s) => `${WEEKDAYS[weekday(s)]}, ${shortDate(s)}`;

export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const toHHMM = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(Math.round(min % 60))}`;

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
/** Every usable photo of a place, the main one first. */
export const photosOf = (place) => [place.photo, ...(Array.isArray(place.gallery) ? place.gallery : [])].filter((p) => p && safeImg(p.src));
export const safeImg = (u) => (/^img\/[^\\:?#]+$/i.test(u || '') && !u.includes('..') ? u : '');

export function haversineKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** 45 -> '45 min', 120 -> '2h', 150 -> '2h30'. */
export function fmtDur(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${m % 60 ? pad(m % 60) : ''}`;
}

/** 'Ilha das Couves (saída de Picinguaba)' -> {title: 'Ilha das Couves', sub: 'Saída de Picinguaba'} */
export function splitName(name) {
  const text = String(name ?? '');
  const m = text.match(/^(.*\S)\s*\(([^()]*)\)\s*$/);
  if (!m) return { title: text, sub: '' };
  return { title: m[1], sub: m[2].charAt(0).toLocaleUpperCase('pt-BR') + m[2].slice(1) };
}
export const shortName = (name) => splitName(name).title;
export const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : '');
