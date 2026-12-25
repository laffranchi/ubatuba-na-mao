import { data } from '../catalog.js';
import { esc, photosOf, safeUrl } from '../util.js';
import { nameHtml, topbar } from './common.js';

export function renderCredits(root) {
  const photos = data.places.flatMap((p) => photosOf(p).map((photo) => ({ ...p, photo })));
  root.innerHTML = `${topbar('Créditos')}
    <main class="page">
      <h2>Fotos</h2>
      ${photos.length ? `<ul class="credits">${photos.map((p) => {
        const url = safeUrl(p.photo.source);
        return `<li><strong>${nameHtml(p)}</strong><br>${esc(p.photo.author || 'Autor não informado')} · ${esc(p.photo.license || 'licença não informada')}
          ${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">fonte</a>` : ''}</li>`;
      }).join('')}</ul>` : '<p class="muted">Nenhuma foto no catálogo.</p>'}
      <h2>Dados e software</h2>
      <ul class="credits">
        <li>Mapa e coordenadas: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors (licença ODbL)</li>
        <li>Rotas, distâncias e tempos de carro: <a href="https://project-osrm.org/" target="_blank" rel="noopener noreferrer">OSRM</a></li>
        <li>Clima: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> (CC BY 4.0)</li>
        <li>Fotos: <a href="https://commons.wikimedia.org/" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>, cada uma com autor e licença acima</li>
        <li>Ícones 3D: <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener noreferrer">Fluent Emoji</a>, © Microsoft Corporation (licença MIT)</li>
        <li>Fonte: <a href="assets/fonts/OFL-quicksand.txt" target="_blank" rel="noopener">Quicksand</a> (SIL Open Font License 1.1)</li>
        <li>Biblioteca de mapa: Leaflet 1.9.4 (BSD-2-Clause)</li>
      </ul>
    </main>`;
}
