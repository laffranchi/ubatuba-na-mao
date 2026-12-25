// Changing a choice after the swipe. `verdict` null sends the place back to the deck.
export function setVerdict(trip, id, verdict, now = Date.now()) {
  if (verdict) trip.swipes[id] = verdict;
  else delete trip.swipes[id];
  trip.swipedAt = { ...trip.swipedAt, [id]: now };
  if (verdict === 'dislike') { if (trip.pins) delete trip.pins[id]; }
  else trip.removed = (trip.removed || []).filter((x) => x !== id);
}
