// Static data (places, driving matrix, basemap) and display metadata.
export const CATEGORY = {
  praia: { label: 'Praia', icon: 'praia', colors: ['#1b9aaa', '#f2c879'] },
  cachoeira: { label: 'Cachoeira', icon: 'cachoeira', colors: ['#146b5a', '#7fd1c4'] },
  trilha: { label: 'Trilha', icon: 'trilha', colors: ['#1f4d2b', '#8fb04a'] },
  cultura: { label: 'Cultura', icon: 'cultura', colors: ['#7a3b2e', '#e0a458'] },
  passeio: { label: 'Passeio', icon: 'passeio', colors: ['#14507a', '#5fc3d9'] },
  mirante: { label: 'Mirante', icon: 'mirante', colors: ['#4b3a78', '#f08a5d'] },
  comida: { label: 'Comida', icon: 'comida', colors: ['#a8432a', '#f3b05a'] },
};
export const categoryOf = (p) => CATEGORY[p.category] || { label: p.category, icon: 'pin', colors: ['#14507a', '#2f7d4f'] };
export const REGION = { sul: 'Região Sul', centro: 'Centro', norte: 'Região Norte' };
export const REGION_POINT = { sul: { lat: -23.51, lng: -45.17 }, centro: { lat: -23.436, lng: -45.072 }, norte: { lat: -23.39, lng: -44.98 } };
export const ACCESS = { carro: 'De carro', trilha: 'Por trilha', barco: 'De barco' };
export const PERIOD = { manha: 'manhã', tarde: 'tarde', noite: 'noite', qualquer: 'qualquer horário' };
export const WHO = { sozinho: 'Sozinho', casal: 'Casal', familia: 'Família', amigos: 'Amigos' };

export const data = { places: [], matrix: null, basemap: null, byId: new Map() };

const json = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
};

export async function loadData() {
  const [places, matrix, basemap] = await Promise.all([
    json('data/places.json'),
    json('data/matrix.json').catch(() => null),
    json('data/basemap.json').catch(() => null),
  ]);
  data.places = places.filter((p) => p && p.id && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  data.matrix = matrix;
  data.basemap = basemap;
  data.byId = new Map(data.places.map((p) => [p.id, p]));
}
