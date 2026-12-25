// "What do you want?" filters. They only change what is shown, never the plan.
import { interestScore, rankDeck } from './planner.js';

export const FILTERS = [
  { id: 'praias', label: 'Praias', icon: 'praia', categories: ['praia'] },
  { id: 'restaurantes', label: 'Restaurantes', icon: 'comida', categories: ['comida'] },
  { id: 'passeios', label: 'Passeios', icon: 'passeio', categories: ['passeio', 'mirante'] },
  { id: 'trilhas', label: 'Trilhas e cachoeiras', icon: 'trilha', categories: ['trilha', 'cachoeira'] },
  { id: 'cultura', label: 'Cultura e entretenimento', icon: 'cultura', categories: ['cultura'], ids: ['roda-gigante'] },
];

/** A category nobody listed still has to be reachable, so it counts as an outing. */
export const groupOf = (place) => (FILTERS.find((f) => f.ids?.includes(place.id)) || FILTERS.find((f) => f.categories.includes(place.category)) || FILTERS[2]).id;

/** Keeps known ids only, in chip order. An empty list means everything. */
export const cleanSelection = (selected) => FILTERS.map((f) => f.id).filter((id) => Array.isArray(selected) && selected.includes(id));

export function toggleFilter(selected, id) {
  if (id === 'tudo') return [];
  return cleanSelection(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
}

export const matchesFilter = (place, selected) => !selected.length || selected.includes(groupOf(place));

/** Attractions first, as before; restaurants after them. */
export const fullDeck = (places, trip) => [
  ...rankDeck(places, trip),
  ...places.filter((p) => p.category === 'comida').sort((a, b) => interestScore(b, trip) - interestScore(a, trip) || a.id.localeCompare(b.id)),
];

export function countByFilter(places) {
  const counts = Object.fromEntries(['tudo', ...FILTERS.map((f) => f.id)].map((id) => [id, 0]));
  for (const p of places) { counts.tudo += 1; counts[groupOf(p)] += 1; }
  return counts;
}

/** Lower case without accents: 'Félix' matches 'felix'. */
export const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
