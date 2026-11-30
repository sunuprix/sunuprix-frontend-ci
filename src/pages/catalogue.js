import { api } from '../api/interface.js';
import { avecEtats } from '../components/etats.js';
import { escapeHtml, formatDate, formatFCFA } from '../utils/format.js';
import { estAncien, libelleFraicheur } from '../utils/fraicheur.js';

const badgeFraicheur = (date) =>
  estAncien(date)
    ? '<span class="badge badge--alerte">ancien relevé</span>'
    : `<span class="badge badge--succes">${escapeHtml(libelleFraicheur(date))}</span>`;

function lignesProduits(produits) {
  return produits
    .map((p) => {
      const o = p.lowest_observation;
      return `<tr>
        <td><a class="lien" href="#/comparer/${p.id}">${escapeHtml(p.name)}</a></td>
        <td class="masquer-mobile"><span class="badge">${escapeHtml(p.category_name)}</span></td>
        <td class="masquer-mobile">/${escapeHtml(p.unit)}</td>
        <td class="nombre">${p.markets_count}</td>
        <td class="nombre masquer-mobile">${p.approved_count}</td>
        <td class="nombre">${o ? formatFCFA(o.price) : '—'}</td>
        <td>${o ? `${formatDate(o.observed_at)} ${badgeFraicheur(o.observed_at)}` : '<span class="badge">aucun relevé</span>'}</td>
      </tr>`;
    })
    .join('');
}

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Catalogue</p>
      <h1>Les produits suivis</h1>
      <p class="lede">Prix observés dans les marchés sénégalais, en FCFA. Chaque relevé est daté et sourcé ; les plus anciens sont signalés.</p>
    </header>
    <div class="puces" data-zone="categories" role="group" aria-label="Filtrer par catégorie">
      <span class="etat etat--chargement"><span class="spinner" aria-hidden="true"></span>Chargement…</span>
    </div>
    <div data-zone="produits"></div>
    <section class="section-marches" aria-labelledby="marches-titre">
      <h2 id="marches-titre">Marchés couverts</h2>
      <p class="lede">Chaque marché est rattaché à une zone. Le catalogue affiche la zone ; la comparaison trie par distance quand la position est disponible.</p>
      <div data-zone="marches"></div>
    </section>`;

  const zoneCategories = el.querySelector('[data-zone="categories"]');
  const zoneProduits = el.querySelector('[data-zone="produits"]');
  let categorie = null;

  const chargerProduits = () =>
    avecEtats(
      zoneProduits,
      () => api.getProducts({ category_id: categorie ?? undefined }),
      (produits) =>
        (zoneProduits.innerHTML = `<div class="tableau-conteneur"><table>
          <caption class="sr-only">Produits et plus bas relevé approuvé</caption>
          <thead><tr><th scope="col">Produit</th><th scope="col" class="masquer-mobile">Catégorie</th><th scope="col" class="masquer-mobile">Unité</th><th scope="col">Marchés</th><th scope="col" class="masquer-mobile">Relevés</th><th scope="col">Plus bas</th><th scope="col">Date</th></tr></thead>
          <tbody>${lignesProduits(produits)}</tbody></table></div>`),
      { vide: 'Aucun produit dans cette catégorie.' },
    );

  try {
    const categories = await api.getCategories();
    zoneCategories.innerHTML = [
      { id: '', name: 'Toutes' },
      ...categories,
    ]
      .map(
        (c) =>
          `<button type="button" class="puce" data-id="${escapeHtml(c.id)}" aria-pressed="${c.id === '' ? 'true' : 'false'}">${escapeHtml(c.name)}</button>`,
      )
      .join('');
  } catch {
    zoneCategories.innerHTML = '';
  }

  zoneCategories.addEventListener('click', (ev) => {
    const bouton = ev.target.closest('button[data-id]');
    if (!bouton) return;
    categorie = bouton.dataset.id ? Number(bouton.dataset.id) : null;
    for (const b of zoneCategories.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === bouton));
    chargerProduits();
  });

  chargerProduits();

  avecEtats(
    el.querySelector('[data-zone="marches"]'),
    () => api.getMarkets(),
    (marches) => {
      el.querySelector('[data-zone="marches"]').innerHTML = `<div class="tableau-conteneur"><table>
        <caption class="sr-only">Marchés couverts</caption>
        <thead><tr><th scope="col">Marché</th><th scope="col">Zone</th></tr></thead>
        <tbody>${marches
          .map(
            (m) =>
              `<tr><td>${escapeHtml(m.name)}</td><td><span class="badge">${escapeHtml(m.area)}</span></td></tr>`,
          )
          .join('')}</tbody></table></div>`;
    },
    { vide: 'Aucun marché enregistré.' },
  );
}
