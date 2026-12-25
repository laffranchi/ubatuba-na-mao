// A trip packed into a URL fragment. The fragment never reaches a server.
// Everything read back is untrusted: strict validation, size caps, unknown places dropped.
import { dateRange, addDays, toMin } from './util.js';

export const MAX_PAYLOAD = 12000; // characters in the link
export const MAX_JSON = 40000; // bytes after decompression
export const MAX_DAYS = 10;
export const BOUNDS = { latMin: -23.62, latMax: -23.18, lngMin: -45.35, lngMax: -44.68 };
const WHO = ['sozinho', 'casal', 'familia', 'amigos'];
const INTERESTS = ['natureza', 'cultura', 'comida', 'aventura', 'relax', 'familia'];
const VERDICT = { s: 'super', l: 'like', m: 'maybe', d: 'dislike' };
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;

export class ShareError extends Error {}
const fail = (message) => { throw new ShareError(message); };

const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) fail('Link incompleto ou alterado.');
  try {
    return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  } catch { return fail('Link incompleto ou alterado.'); }
}

/** Runs bytes through a (de)compression stream, stopping as soon as the output passes `limit`. */
async function pipe(bytes, stream, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); fail('Link grande demais.'); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

const shortVerdicts = (swipes) => Object.fromEntries(Object.entries(swipes || {}).map(([id, v]) => [id, v === 'super' ? 's' : v === 'like' ? 'l' : v === 'maybe' ? 'm' : 'd']));

export async function encodeTrip(trip, { includeLodging = false, compress = typeof CompressionStream === 'function' } = {}) {
  const body = {
    v: 1,
    d: [trip.dates[0], trip.dates.length],
    t: [trip.dayStart, trip.dayEnd],
    w: trip.who,
    i: trip.interests || [],
    s: shortVerdicts(trip.swipes),
    n: trip.pins || {},
    x: trip.removed || [],
    p: trip.plan ? trip.plan.days : null,
  };
  if (includeLodging && trip.lodging) body.l = [Number(trip.lodging.lat.toFixed(5)), Number(trip.lodging.lng.toFixed(5)), trip.lodging.region || null];
  return pack(body, compress);
}

async function pack(body, compress) {
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  return compress
    ? `z${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw'), MAX_JSON))}`
    : `j${toBase64Url(bytes)}`;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function validDate(s) {
  return typeof s === 'string' && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && addDays(s, 0) === s;
}
const validTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

async function unpack(payload) {
  if (typeof payload !== 'string' || payload.length < 2) fail('Link vazio.');
  if (payload.length > MAX_PAYLOAD) fail('Link grande demais.');
  const kind = payload[0];
  let bytes = fromBase64Url(payload.slice(1));
  if (kind === 'z') {
    if (typeof DecompressionStream !== 'function') fail('Este navegador não abre este link. Atualize o Chrome.');
    try { bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_JSON); } catch (e) {
      if (e instanceof ShareError) throw e;
      fail('Link incompleto ou alterado.');
    }
  } else if (kind !== 'j') fail('Versão de link desconhecida.');
  if (bytes.length > MAX_JSON) fail('Link grande demais.');
  let body;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { fail('Link incompleto ou alterado.'); }
  if (!isObject(body) || body.v !== 1) fail('Versão de link desconhecida.');
  return body;
}

/** A nickname: one short line, no control or direction characters. */
export const cleanName = (v) => (typeof v === 'string' ? [...v.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 20).join('').trim() : '');
const PERSON = /^[a-z0-9]{8,20}$/;

/** Somebody's choices only: no dates, lodging or position. */
export async function encodeList({ id, name, swipes }, { compress = typeof CompressionStream === 'function' } = {}) {
  return pack({ v: 1, k: 'list', u: id, n: cleanName(name), s: shortVerdicts(swipes) }, compress);
}

export async function decodeList(payload, knownIds) {
  const body = await unpack(payload);
  const name = cleanName(body.n);
  if (body.k !== 'list' || !name || typeof body.u !== 'string' || !PERSON.test(body.u)) fail('Este link não é de uma lista.');
  const swipes = Object.fromEntries((isObject(body.s) ? Object.entries(body.s) : []).filter(([id, v]) => Object.hasOwn(VERDICT, v) && ID.test(id) && knownIds.has(id)).map(([id, v]) => [id, VERDICT[v]]));
  if (!Object.keys(swipes).length) fail('Esta lista está vazia.');
  return { id: body.u, name, swipes };
}

/**
 * @param knownIds Set of place ids in the catalogue
 * @returns {{trip: object, dropped: number}} a trip without id
 */
export async function decodeTrip(payload, knownIds) {
  const body = await unpack(payload);

  const [first, count] = Array.isArray(body.d) ? body.d : [];
  if (!validDate(first) || !Number.isInteger(count) || count < 1 || count > MAX_DAYS) fail('Datas inválidas.');
  const [dayStart, dayEnd] = Array.isArray(body.t) ? body.t : [];
  if (!validTime(dayStart) || !validTime(dayEnd) || toMin(dayEnd) - toMin(dayStart) < 120) fail('Horários inválidos.');
  if (!WHO.includes(body.w)) fail('Dados da viagem inválidos.');

  const dropped = new Set();
  const known = (id) => {
    if (typeof id === 'string' && ID.test(id) && knownIds.has(id)) return true;
    dropped.add(String(id).slice(0, 60));
    return false;
  };
  const day = (v) => Number.isInteger(v) && v >= 0 && v < count;
  const entries = (v) => (isObject(v) ? Object.entries(v) : []);

  const swipes = Object.fromEntries(entries(body.s).filter(([id, v]) => Object.hasOwn(VERDICT, v) && known(id)).map(([id, v]) => [id, VERDICT[v]]));
  const pins = Object.fromEntries(entries(body.n).filter(([id, v]) => day(v) && known(id)));
  const removed = Array.isArray(body.x) ? [...new Set(body.x.filter(known))] : [];
  let plan = null;
  if (Array.isArray(body.p)) {
    if (body.p.length !== count || !body.p.every(Array.isArray)) fail('Roteiro inválido.');
    const seen = new Set();
    plan = {
      days: body.p.map((ids) => ids.filter((id) => known(id) && !seen.has(id) && seen.add(id))),
      suggested: [], unplaced: [],
    };
  }
  let lodging = null;
  if (Array.isArray(body.l)) {
    const [lat, lng, region] = body.l;
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax) {
      lodging = { lat, lng, region: ['sul', 'centro', 'norte'].includes(region) ? region : null };
    }
  }
  const interests = Array.isArray(body.i) ? INTERESTS.filter((x) => body.i.includes(x)) : [];
  return {
    trip: { dates: dateRange(first, addDays(first, count - 1)), dayStart, dayEnd, who: body.w, interests, lodging, swipes, pins, removed, plan },
    dropped: dropped.size,
  };
}
