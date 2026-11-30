import { api } from '../api/interface.js';
import { avecEtats } from '../components/etats.js';
import { ongletsCatalogue } from '../components/onglets.js';
import { escapeHtml, formatFCFA } from '../utils/format.js';

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Catalogue</p>
      <h1>Catégories</h1>
      <p class="lede">Chaque catégorie regroupe des produits comparables. Ouvrez-en une pour filtrer le catalogue ; le prix affiché est le plus bas relevé approuvé de la catégorie.</p>
    </header>
    ${ongletsCatalogue('/categories')}
    <div data-zone="categories"></div>`;

  const zone = el.querySelector('[data-zone="categories"]');

  await avecEtats(
    zone,
    async () => {
      const [categories, produits] = await Promise.all([api.getCategories(), api.getProducts()]);
      return { categories, produits };
    },
    ({ categories, produits }) => {
      zone.innerHTML = `<div class="grille-categories">${categories
        .map((c) => {
          const liste = produits.filter((p) => p.category_id === c.id);
          const avecReleve = liste.filter((p) => p.lowest_observation);
          const plusBas = avecReleve.reduce(
            (min, p) => (!min || p.lowest_observation.price < min.lowest_observation.price ? p : min),
            null,
          );
          return `<a class="categorie" href="#/catalogue?category_id=${c.id}">
            <span class="categorie__nom">${escapeHtml(c.name)}</span>
            <span class="categorie__meta">${liste.length} produit${liste.length > 1 ? 's' : ''} · ${avecReleve.length} avec relevé</span>
            <span class="categorie__prix">${
              plusBas
                ? `Dès ${formatFCFA(plusBas.lowest_observation.price)} · ${escapeHtml(plusBas.name)}`
                : 'Aucun relevé approuvé'
            }</span>
          </a>`;
        })
        .join('')}</div>`;
    },
    { vide: 'Aucune catégorie enregistrée.', estVide: ({ categories }) => !categories.length },
  );
}
