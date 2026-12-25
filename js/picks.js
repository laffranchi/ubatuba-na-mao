// "Maybe" comes back once, at the end of the deck. A second "maybe" settles it.
const settled = (trip, id) => (trip.settled || []).includes(id);
export const isOpen = (trip, id) => !trip.swipes[id] || (trip.swipes[id] === 'maybe' && !settled(trip, id));
export function settle(trip, id, on) {
  trip.settled = (trip.settled || []).filter((x) => x !== id);
  if (on) trip.settled.push(id);
}
/** New places first, then the "maybes", oldest first. */
export function queue(trip, places) {
  const open = places.filter((p) => isOpen(trip, p.id));
  const at = (p) => trip.swipedAt?.[p.id] || 0;
  return [...open.filter((p) => !trip.swipes[p.id]), ...open.filter((p) => trip.swipes[p.id]).sort((a, b) => at(a) - at(b))];
}

// Changing a choice after the swipe. `verdict` null sends the place back to the deck.
export function setVerdict(trip, id, verdict, now = Date.now()) {
  if (verdict) trip.swipes[id] = verdict;
  else delete trip.swipes[id];
  settle(trip, id, false);
  trip.swipedAt = { ...trip.swipedAt, [id]: now };
  if (verdict === 'dislike') { if (trip.pins) delete trip.pins[id]; }
  else trip.removed = (trip.removed || []).filter((x) => x !== id);
}
