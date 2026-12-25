// External navigation links. Only coordinates or the place name leave the device, never trip data.
import { shortName } from './util.js';

export const CETESB_URL = 'https://cetesb.sp.gov.br/praias/';
export const navPoint = (p) => (Number.isFinite(p.nav?.lat) && Number.isFinite(p.nav?.lng) ? p.nav : p);
export function wazeUrl(place) {
  const { lat, lng } = navPoint(place);
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}
export function gmapsUrl(place) {
  const { lat, lng } = navPoint(place);
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}
/** Official Maps URL: by place id when known, otherwise by name. */
export function reviewsUrl(place) {
  const id = /^[A-Za-z0-9_-]{10,300}$/.test(place.googlePlaceId || '') ? place.googlePlaceId : '';
  const query = encodeURIComponent(id ? shortName(place.name) : `${shortName(place.name)} Ubatuba SP`);
  return `https://www.google.com/maps/search/?api=1&query=${query}${id ? `&query_place_id=${id}` : ''}`;
}
export const routeTitle = (place) => ({ barco: 'Rota até o embarque', trilha: 'Rota até o início da trilha' }[place.access] || 'Como chegar');
export const isBeach = (place) => place.category === 'praia' || /^praia /i.test(place.name || '');
