import { api } from '../api/interface.js';
import { escapeHtml } from '../utils/format.js';
import { PHOTO_TAILLE_MAX, PHOTO_TYPES, validerContribution } from '../utils/validation.js';

/** Date locale au format attendu par <input type="datetime-local">. */
function dateLocale(date = new Date()) {
  const deux = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}T${deux(date.getHours())}:${deux(date.getMinutes())}`;
}

const optionsMarches = (marches) => {
  const parZone = new Map();
  for (const m of marches) {
    if (!parZone.has(m.area)) parZone.set(m.area, []);
    parZone.get(m.area).push(m);
  }
  return [...parZone.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'fr'))
    .map(
      ([zone, liste]) =>
        `<optgroup label="${escapeHtml(zone)}">${liste
          .map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`)
          .join('')}</optgroup>`,
    )
    .join('');
};

const champErreur = (nom) => `<p class="champ__erreur" data-erreur="${nom}" role="alert"></p>`;

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Contribution</p>
      <h1>Proposer un relevé</h1>
      <p class="lede">Indiquez le produit, le marché, le prix observé et la date. Un administrateur vérifie chaque relevé avant publication : il n'apparaît pas immédiatement au catalogue.</p>
    </header>
    <div class="formulaire surface">
      <form novalidate>
        <div class="champ">
          <label for="product_id">Produit</label>
          <select id="product_id" name="product_id" required><option value="">Chargement…</option></select>
          ${champErreur('product_id')}
        </div>
        <div class="champ">
          <label for="market_id">Marché</label>
          <select id="market_id" name="market_id" required><option value="">Chargement…</option></select>
          ${champErreur('market_id')}
        </div>
        <div class="champ">
          <label for="price">Prix observé (FCFA)</label>
          <input id="price" name="price" type="number" min="1" step="1" inputmode="numeric" required />
          ${champErreur('price')}
        </div>
        <div class="champ">
          <label for="observed_at">Date et heure de l'observation</label>
          <input id="observed_at" name="observed_at" type="datetime-local" value="${dateLocale()}" required />
          ${champErreur('observed_at')}
        </div>
        <div class="champ">
          <label for="source_note">Source ou note</label>
          <textarea id="source_note" name="source_note" rows="3" required placeholder="Affichage sur l'étal, ticket de caisse, observation directe…"></textarea>
          ${champErreur('source_note')}
        </div>
        <div class="champ">
          <label for="photo">Photo de preuve (facultatif)</label>
          <input id="photo" name="photo" type="file" accept="${PHOTO_TYPES.join(',')}" />
          <p class="champ__aide">JPEG, PNG ou WebP, ${PHOTO_TAILLE_MAX / 1024 / 1024} Mo maximum.</p>
          ${champErreur('photo')}
        </div>
        <button type="submit" class="bouton">Envoyer le relevé</button>
      </form>
      <div data-zone="message" aria-live="polite"></div>
    </div>`;

  const form = el.querySelector('form');
  const bouton = form.querySelector('button[type="submit"]');
  const message = el.querySelector('[data-zone="message"]');
  const selecteurProduit = form.elements.product_id;
  const selecteurMarche = form.elements.market_id;

  const effacerErreurs = () => {
    for (const p of form.querySelectorAll('[data-erreur]')) p.textContent = '';
    for (const champ of form.querySelectorAll('[aria-invalid]')) champ.removeAttribute('aria-invalid');
  };

  const afficherErreurs = (erreurs) => {
    let premier = null;
    for (const [nom, texte] of Object.entries(erreurs)) {
      const paragraphe = form.querySelector(`[data-erreur="${nom}"]`);
      if (paragraphe) paragraphe.textContent = texte;
      const champ = form.elements[nom];
      if (champ) {
        champ.setAttribute('aria-invalid', 'true');
        premier ??= champ;
      }
    }
    premier?.focus();
  };

  try {
    const [produits, marches] = await Promise.all([api.getProducts(), api.getMarkets()]);
    selecteurProduit.innerHTML =
      '<option value="">Choisir un produit…</option>' +
      produits
        .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (/${escapeHtml(p.unit)})</option>`)
        .join('');
    selecteurMarche.innerHTML = '<option value="">Choisir un marché…</option>' + optionsMarches(marches);
  } catch (err) {
    message.innerHTML = `<p class="etat etat--erreur" role="alert">${escapeHtml(err.message)} Impossible de charger les produits et les marchés pour le moment.</p>`;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    effacerErreurs();
    message.innerHTML = '';

    const valeurs = {
      product_id: selecteurProduit.value,
      market_id: selecteurMarche.value,
      price: form.elements.price.value,
      observed_at: form.elements.observed_at.value,
      source_note: form.elements.source_note.value,
      photo: form.elements.photo.files[0],
    };

    const erreurs = validerContribution(valeurs);
    if (Object.keys(erreurs).length) {
      afficherErreurs(erreurs);
      return;
    }

    const fd = new FormData();
    fd.set('product_id', valeurs.product_id);
    fd.set('market_id', valeurs.market_id);
    fd.set('price', String(Number(valeurs.price)));
    fd.set('observed_at', new Date(valeurs.observed_at).toISOString());
    fd.set('source_note', valeurs.source_note.trim());
    if (valeurs.photo?.size) fd.set('photo', valeurs.photo);

    bouton.disabled = true;
    bouton.textContent = 'Envoi…';
    try {
      await api.submitPrice(fd);
      form.reset();
      form.elements.observed_at.value = dateLocale();
      message.innerHTML = `<p class="etat etat--succes" role="status">Relevé enregistré, en attente de validation. <a class="lien" href="#/mes-contributions">Suivre mes contributions</a></p>`;
    } catch (err) {
      message.innerHTML = `<p class="etat etat--erreur" role="alert">${escapeHtml(err.message)}</p>`;
    } finally {
      bouton.disabled = false;
      bouton.textContent = 'Envoyer le relevé';
    }
  });
}
