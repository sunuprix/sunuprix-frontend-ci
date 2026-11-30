/** Onglets communs aux trois vues du catalogue. `courant` est un chemin de route : /catalogue, /categories, /marches. */
export const ongletsCatalogue = (courant) => `
  <nav class="tabs" aria-label="Vues du catalogue">
    <a href="#/catalogue"${courant === '/catalogue' ? ' aria-current="page"' : ''}>Produits</a>
    <a href="#/categories"${courant === '/categories' ? ' aria-current="page"' : ''}>Catégories</a>
    <a href="#/marches"${courant === '/marches' ? ' aria-current="page"' : ''}>Marchés</a>
  </nav>`;
