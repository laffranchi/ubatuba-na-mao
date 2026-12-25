// Trips saved in localStorage.
const KEY = 'unm.trips';
let memory = null;

export function loadTrips() {
  if (memory) return memory;
  try { memory = JSON.parse(localStorage.getItem(KEY)); } catch { memory = null; }
  if (!Array.isArray(memory)) memory = [];
  return memory;
}
export const getTrip = (id) => loadTrips().find((t) => t.id === id);

/** Returns false when the browser refused to persist (private mode, quota). */
export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(loadTrips())); return true; } catch { return false; }
}
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* lasts until the page closes */ } };

// Who I am in the lists I send: a random id, so a newer list replaces the older one, and a nickname.
let me = null;
export function getMe() {
  me ||= read('unm.me', null);
  if (!/^[a-z0-9]{8,20}$/.test(me?.id || '')) {
    me = { id: [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 36).toString(36)).join(''), name: '' };
    write('unm.me', me);
  }
  return me;
}
export function setMyName(name) { me = { ...getMe(), name }; write('unm.me', me); }

// A list opened before there is any trip joins the next one created here.
export const keepForLater = (person) => write('unm.inbox', [...read('unm.inbox', []).filter((p) => p.id !== person.id), { ...person, at: Date.now() }].slice(-6));

export function addTrip(trip) {
  const waiting = read('unm.inbox', []);
  if (waiting.length) { trip.family = waiting; write('unm.inbox', []); }
  loadTrips().unshift(trip);
  return persist();
}
export function removeTrip(id) { memory = loadTrips().filter((t) => t.id !== id); persist(); }
