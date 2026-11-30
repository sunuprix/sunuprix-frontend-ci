import { api } from '../api/interface.js';
import { badgeStatut } from '../components/statut.js';
import { avecEtats } from '../components/etats.js';
import { escapeHtml, formatDateHeure, formatFCFA, urlSure } from '../utils/format.js';

const compte = (releves, statut) => releves.filter((r) => r.status === statut).length;

function lignes(releves) {
  return releves
    .map((r) => {
      const photo = urlSure(r.photo_url);
      return `<tr>
        <td>${escapeHtml(r.product_name)}<span class="cellule__detail">/ ${escapeHtml(r.unit)}</span></td>
        <td>${escapeHtml(r.market_name)}<span class="cellule__detail">${escapeHtml(r.market_area)}</span></td>
        <td class="nombre">${formatFCFA(r.price)}</td>
        <td class="masquer-mobile">${formatDateHeure(r.observed_at)}</td>
        <td>${badgeStatut(r.status)}${r.reason ? `<span class="cellule__detail">${escapeHtml(r.reason)}</span>` : ''}</td>
        <td>${photo ? `<a class="lien" href="${escapeHtml(photo)}" target="_blank" rel="noopener">Photo</a>` : '—'}</td>
      </tr>`;
    })
    .join('');
}

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Suivi</p>
      <h1>Mes contributions</h1>
      <p class="lede">Chaque relevé envoyé est contrôlé puis validé ou refusé par un administrateur. Le motif d'un refus est affiché ici.</p>
    </header>
    <div class="compteurs" data-zone="compteurs"></div>
    <div class="filtres">
      <div class="champ">
        <label for="statut">Statut</label>
        <select id="statut">
          <option value="">Tous</option>
          <option value="PENDING">En attente</option>
          <option value="APPROVED">Approuvés</option>
          <option value="REJECTED">Refusés</option>
        </select>
      </div>
      <a class="bouton" href="#/contribuer">Nouveau relevé</a>
    </div>
    <div data-zone="liste" aria-live="polite"></div>`;

  const zoneListe = el.querySelector('[data-zone="liste"]');
  const zoneCompteurs = el.querySelector('[data-zone="compteurs"]');
  const selecteur = el.querySelector('#statut');
  let releves = [];

  const afficherListe = () => {
    const filtre = selecteur.value;
    const affiches = filtre ? releves.filter((r) => r.status === filtre) : releves;
    if (!affiches.length) {
      zoneListe.innerHTML = `<p class="etat etat--vide" role="status">${
        releves.length ? 'Aucun relevé avec ce statut.' : 'Vous n’avez pas encore proposé de relevé.'
      }</p>`;
      return;
    }
    zoneListe.innerHTML = `<div class="tableau-conteneur"><table>
      <caption class="sr-only">Mes relevés et leur statut</caption>
      <thead><tr><th scope="col">Produit</th><th scope="col">Marché</th><th scope="col">Prix</th><th scope="col" class="masquer-mobile">Observé le</th><th scope="col">Statut</th><th scope="col">Photo</th></tr></thead>
      <tbody>${lignes(affiches)}</tbody></table></div>`;
  };

  const afficherCompteurs = () => {
    zoneCompteurs.innerHTML = [
      ['En attente', compte(releves, 'PENDING')],
      ['Approuvés', compte(releves, 'APPROVED')],
      ['Refusés', compte(releves, 'REJECTED')],
    ]
      .map(
        ([libelle, valeur]) =>
          `<div class="compteur"><span class="compteur__valeur">${valeur}</span><span class="compteur__libelle">${libelle}</span></div>`,
      )
      .join('');
  };

  selecteur.addEventListener('change', afficherListe);

  await avecEtats(zoneListe, () => api.getMyPrices(), (donnees) => {
    releves = donnees;
    afficherCompteurs();
    afficherListe();
  }, { vide: 'Vous n’avez pas encore proposé de relevé.', estVide: () => false });
}
