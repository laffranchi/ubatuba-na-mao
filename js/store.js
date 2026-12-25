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
export function addTrip(trip) { loadTrips().unshift(trip); return persist(); }
export function removeTrip(id) { memory = loadTrips().filter((t) => t.id !== id); persist(); }
