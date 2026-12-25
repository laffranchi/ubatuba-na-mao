// Lists sent by relatives through a link, kept inside the trip as trip.family.
export const MAX_FAMILY = 6;
const POINTS = { super: 6, like: 4, maybe: 1, dislike: -4 };
const wanted = (v) => v === 'super' || v === 'like';

export const familyScore = (trip, id) => (trip.family || []).reduce((sum, m) => sum + (POINTS[m.swipes[id]] || 0), 0);
export const familyWants = (trip, id) => (trip.family || []).filter((m) => wanted(m.swipes[id]));

/** "Tainá quer", "Tainá e Leo querem". */
export function wantsText(members) {
  const names = members.map((m) => m.name);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)} querem` : `${names[0]} quer`;
}

/** Adds a list, or replaces the older one from the same phone. */
export function attach(trip, person, now = Date.now()) {
  const others = (trip.family || []).filter((m) => m.id !== person.id);
  if (others.length >= MAX_FAMILY) return false;
  trip.family = [...others, { id: person.id, name: person.name, swipes: person.swipes, at: now }];
  return true;
}

/** Places somebody wants, most wanted first. `everyone` = the user and all relatives want it. */
export function matches(trip, places) {
  const people = [{ id: 'me', name: 'Você', swipes: trip.swipes }, ...(trip.family || [])];
  return places.map((place) => {
    const votes = people.map((p) => ({ name: p.name, verdict: p.swipes[place.id] })).filter((v) => v.verdict);
    const yes = votes.filter((v) => wanted(v.verdict));
    return { place, votes, count: yes.length, stars: yes.filter((v) => v.verdict === 'super').length, everyone: people.length > 1 && yes.length === people.length };
  }).filter((m) => m.count).sort((a, b) => b.count - a.count || b.stars - a.stars || a.place.name.localeCompare(b.place.name, 'pt-BR'));
}
