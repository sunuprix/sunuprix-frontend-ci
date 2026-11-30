import { api } from '../api/interface.js';
import { escapeHtml, formatDateHeure, formatFCFA, urlSure } from '../utils/format.js';
import { estAncien, libelleFraicheur } from '../utils/fraicheur.js';

function carteReleve(p) {
  const photo = urlSure(p.photo_url);
  const alertes = p.alerts ?? [];
  return `<article class="releve releve--moderation" data-releve="${p.id}">
    <div class="releve__prix">${formatFCFA(p.price)}<span> / ${escapeHtml(p.unit)}</span></div>
    <div class="releve__corps">
      <h2 class="releve__titre">${escapeHtml(p.product_name)} · ${escapeHtml(p.market_name)}
        <span class="badge">${escapeHtml(p.market_area)}</span>
      </h2>
      <p class="releve__meta">Observé le ${formatDateHeure(p.observed_at)} ${
        estAncien(p.observed_at)
          ? `<span class="badge badge--alerte">ancien relevé · ${escapeHtml(libelleFraicheur(p.observed_at))}</span>`
          : `<span class="badge badge--succes">${escapeHtml(libelleFraicheur(p.observed_at))}</span>`
      }</p>
      <p class="releve__meta">Source : ${escapeHtml(p.source_note)} · proposé par ${escapeHtml(p.contributor_username ?? 'inconnu')}</p>
      ${photo ? `<p class="releve__meta"><a class="lien" href="${escapeHtml(photo)}" target="_blank" rel="noopener">Voir la photo de preuve</a></p>` : '<p class="releve__meta">Aucune photo.</p>'}
      <p class="releve__labels">${
        alertes.length
          ? alertes.map((a) => `<span class="badge badge--alerte">${escapeHtml(a)}</span>`).join(' ')
          : '<span class="badge badge--succes">aucune alerte automatique</span>'
      }</p>
      <div class="actions">
        <button type="button" class="bouton" data-action="approuver" data-id="${p.id}">Approuver</button>
        <button type="button" class="bouton bouton--secondaire" data-action="refuser" data-id="${p.id}" aria-expanded="false">Refuser…</button>
      </div>
      <form class="refus" data-refus="${p.id}" hidden>
        <div class="champ">
          <label for="motif-${p.id}">Motif du refus (obligatoire)</label>
          <input id="motif-${p.id}" name="reason" required placeholder="Photo illisible, prix incohérent…" />
        </div>
        <button type="submit" class="bouton bouton--danger">Confirmer le refus</button>
      </form>
    </div>
  </article>`;
}

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Modération</p>
      <h1>Relevés en attente</h1>
      <p class="lede">Vérifiez le produit, le marché, la date et la source. Une approbation publie le relevé au catalogue ; un refus exige un motif, que le contributeur verra.</p>
    </header>
    <div class="filtres">
      <p class="resultat__compte" data-zone="compte"></p>
      <button type="button" class="bouton bouton--secondaire" data-action="rafraichir">Rafraîchir</button>
    </div>
    <div data-zone="message" aria-live="polite"></div>
    <div data-zone="file" aria-live="polite"></div>`;

  const zoneFile = el.querySelector('[data-zone="file"]');
  const zoneCompte = el.querySelector('[data-zone="compte"]');
  const zoneMessage = el.querySelector('[data-zone="message"]');
  const boutonRafraichir = el.querySelector('[data-action="rafraichir"]');

  async function charger() {
    zoneFile.innerHTML = '<p class="etat etat--chargement" role="status"><span class="spinner" aria-hidden="true"></span>Chargement de la file…</p>';
    try {
      const file = await api.getPendingPrices();
      zoneCompte.textContent = `${file.length} relevé${file.length > 1 ? 's' : ''} en attente`;
      zoneFile.innerHTML = file.length
        ? file.map(carteReleve).join('')
        : '<p class="etat etat--vide" role="status">Aucun relevé en attente. La file est vide.</p>';
    } catch (err) {
      zoneFile.innerHTML = `<p class="etat etat--erreur" role="alert">${escapeHtml(err.message)}</p>`;
    }
  }

  function dire(texte, erreur = false) {
    zoneMessage.innerHTML = `<p class="etat ${erreur ? 'etat--erreur' : 'etat--succes'}" role="${erreur ? 'alert' : 'status'}">${escapeHtml(texte)}</p>`;
  }

  async function decider(action, id, motif) {
    try {
      if (action === 'approuver') await api.approvePrice(id);
      else await api.rejectPrice(id, motif);
      dire(action === 'approuver' ? 'Relevé approuvé et publié au catalogue.' : 'Relevé refusé, le motif est enregistré.');
      await charger();
    } catch (err) {
      dire(err.message, true);
      for (const bouton of zoneFile.querySelectorAll('[data-action="approuver"]')) bouton.disabled = false;
    }
  }

  zoneFile.addEventListener('click', (ev) => {
    const bouton = ev.target.closest('button[data-action]');
    if (!bouton) return;
    const id = Number(bouton.dataset.id);

    if (bouton.dataset.action === 'approuver') {
      bouton.disabled = true;
      decider('approuver', id);
      return;
    }
    if (bouton.dataset.action === 'refuser') {
      const formulaire = zoneFile.querySelector(`[data-refus="${id}"]`);
      if (!formulaire) return;
      formulaire.hidden = !formulaire.hidden;
      bouton.setAttribute('aria-expanded', String(!formulaire.hidden));
      if (!formulaire.hidden) formulaire.elements.reason.focus();
    }
  });

  zoneFile.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const formulaire = ev.target.closest('form[data-refus]');
    if (!formulaire) return;
    const motif = formulaire.elements.reason.value.trim();
    if (!motif) {
      formulaire.elements.reason.focus();
      dire('Le motif de refus est obligatoire.', true);
      return;
    }
    decider('refuser', Number(formulaire.dataset.refus), motif);
  });

  boutonRafraichir.addEventListener('click', charger);

  await charger();
}
