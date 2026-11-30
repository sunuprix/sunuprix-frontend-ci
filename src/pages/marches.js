import { api } from '../api/interface.js';
import { avecEtats } from '../components/etats.js';
import { ongletsCatalogue } from '../components/onglets.js';
import { escapeHtml } from '../utils/format.js';

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Catalogue</p>
      <h1>Marchés couverts</h1>
      <p class="lede">Chaque marché est rattaché à une zone. Les relevés approuvés alimentent la comparaison ; quand l'API fournit la position d'un marché, la comparaison peut trier par distance.</p>
    </header>
    ${ongletsCatalogue('/marches')}
    <div data-zone="marches"></div>`;

  const zone = el.querySelector('[data-zone="marches"]');

  await avecEtats(
    zone,
    async () => {
      const [marches, releves] = await Promise.all([api.getMarkets(), api.getPrices()]);
      return { marches, releves };
    },
    ({ marches, releves }) => {
      zone.innerHTML = `<div class="tableau-conteneur"><table>
        <caption class="sr-only">Marchés, zone, produits suivis et relevés approuvés</caption>
        <thead><tr><th scope="col">Marché</th><th scope="col">Zone</th><th scope="col" class="th-nombre">Produits</th><th scope="col" class="th-nombre">Relevés approuvés</th><th scope="col">Position</th></tr></thead>
        <tbody>${marches
          .map((m) => {
            const obs = releves.filter((r) => r.market_id === m.id);
            const produits = new Set(obs.map((r) => r.product_id)).size;
            const position =
              Number.isFinite(m.latitude) && Number.isFinite(m.longitude)
                ? '<span class="badge badge--succes">disponible</span>'
                : '<span class="badge">non fournie</span>';
            return `<tr>
              <td>${escapeHtml(m.name)}</td>
              <td><span class="badge">${escapeHtml(m.area)}</span></td>
              <td class="nombre">${produits}</td>
              <td class="nombre">${obs.length}</td>
              <td>${position}</td>
            </tr>`;
          })
          .join('')}</tbody></table></div>`;
    },
    { vide: 'Aucun marché enregistré.', estVide: ({ marches }) => !marches.length },
  );
}
