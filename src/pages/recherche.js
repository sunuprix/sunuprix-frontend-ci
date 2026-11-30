import { api } from '../api/interface.js';
import { etatErreur, etatVide } from '../components/etats.js';
import { escapeHtml, formatDate, formatFCFA } from '../utils/format.js';
import { estAncien } from '../utils/fraicheur.js';

const carteProduit = (p) => {
  const o = p.lowest_observation;
  return `<a class="produit verre" href="#/comparer/${p.id}">
    <span class="badge">${escapeHtml(p.category_name)}</span>
    <h3 class="produit__nom">${escapeHtml(p.name)}</h3>
    <p class="produit__prix">${o ? formatFCFA(o.price) : '—'} <span>/ ${escapeHtml(p.unit)}</span></p>
    <p class="produit__meta">${p.markets_count} marché${p.markets_count > 1 ? 's' : ''} · ${p.approved_count} relevé${p.approved_count > 1 ? 's' : ''} approuvé${p.approved_count > 1 ? 's' : ''}</p>
    ${o ? `<p class="produit__meta">Plus bas : ${escapeHtml(o.market_name)} · ${formatDate(o.observed_at)} ${estAncien(o.observed_at) ? '<span class="badge badge--alerte">ancien</span>' : ''}</p>` : '<p class="produit__meta">Aucun relevé approuvé.</p>'}
  </a>`;
};

export async function render(el, { query } = {}) {
  const qInitial = (query?.get('q') ?? '').trim();
  const categorieInitiale = query?.get('category_id') ?? '';

  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Recherche</p>
      <h1>Rechercher un produit</h1>
      <p class="lede">Un nom, une catégorie : retrouvez le produit puis comparez les prix marché par marché.</p>
    </header>
    <form class="filtres" role="search" novalidate>
      <div class="champ">
        <label for="q">Produit</label>
        <input id="q" name="q" type="search" value="${escapeHtml(qInitial)}" placeholder="Riz, huile, oignon…" autocomplete="off" />
        <p class="champ__erreur" data-erreur="q" role="alert"></p>
      </div>
      <div class="champ">
        <label for="category_id">Catégorie</label>
        <select id="category_id" name="category_id"><option value="">Toutes</option></select>
      </div>
      <button type="submit" class="bouton">Rechercher</button>
    </form>
    <div data-zone="resultats" aria-live="polite"></div>`;

  const form = el.querySelector('form');
  const champQ = form.elements.q;
  const selectCat = form.elements.category_id;
  const zone = el.querySelector('[data-zone="resultats"]');

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = champQ.value.trim();
    champQ.setAttribute('aria-invalid', String(!q));
    form.querySelector('[data-erreur="q"]').textContent = q ? '' : 'Saisissez au moins un caractère.';
    if (!q) return champQ.focus();
    const params = new URLSearchParams({ q });
    if (selectCat.value) params.set('category_id', selectCat.value);
    const hash = `#/recherche?${params}`;
    if (location.hash === hash) charger(q, selectCat.value);
    else location.hash = hash;
  });

  async function charger(q, categoryId) {
    zone.innerHTML = '<p class="etat etat--chargement" role="status"><span class="spinner" aria-hidden="true"></span>Recherche…</p>';
    try {
      const resultats = await api.searchPrices({ q, category_id: categoryId || undefined });
      if (!resultats.length) {
        zone.innerHTML = etatVide(`Aucun produit ne correspond à « ${q} ».`);
        return;
      }
      zone.innerHTML = `
        <p class="resultat__compte">${resultats.length} produit${resultats.length > 1 ? 's' : ''} trouvé${resultats.length > 1 ? 's' : ''} pour « ${escapeHtml(q)} »</p>
        <div class="grille-produits">${resultats.map(carteProduit).join('')}</div>`;
    } catch (err) {
      zone.innerHTML = `<p class="etat etat--erreur" role="alert">${escapeHtml(err.message)}</p>`;
    }
  }

  try {
    const categories = await api.getCategories();
    selectCat.innerHTML =
      '<option value="">Toutes</option>' +
      categories
        .map(
          (c) =>
            `<option value="${c.id}"${String(c.id) === categorieInitiale ? ' selected' : ''}>${escapeHtml(c.name)}</option>`,
        )
        .join('');
  } catch {
    /* le filtre par catégorie reste facultatif */
  }

  if (qInitial) charger(qInitial, categorieInitiale);
  else {
    zone.innerHTML = '<p class="etat etat--vide" role="status">Saisissez un nom de produit pour lancer la recherche.</p>';
    champQ.focus();
  }
}
