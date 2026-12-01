import { api } from '../api/interface.js';
import { escapeHtml, formatDateHeure, formatFCFA, urlSure } from '../utils/format.js';
import { estAncien, libelleFraicheur } from '../utils/fraicheur.js';
import { aDesCoordonnees, distanceKm, formatDistance, obtenirPosition } from '../utils/geo.js';

const LIBELLES_FIABILITE = { CORROBORE: 'corroboré', PHOTO: 'photo' };

const badgeFraicheur = (date) =>
  estAncien(date)
    ? `<span class="badge badge--alerte">ancien relevé · ${escapeHtml(libelleFraicheur(date))}</span>`
    : `<span class="badge badge--succes">${escapeHtml(libelleFraicheur(date))}</span>`;

export async function render(el, { params } = {}) {
  el.innerHTML = `<p class="etat etat--chargement" role="status"><span class="spinner" aria-hidden="true"></span>Chargement de la comparaison…</p>`;

  let donnees;
  let marches;
  try {
    [donnees, marches] = await Promise.all([api.comparePrices(params.id), api.getMarkets()]);
  } catch (err) {
    el.innerHTML = `
      <h1>Comparaison</h1>
      <p class="etat etat--erreur" role="alert">${escapeHtml(err.message)}</p>
      <p><a class="lien" href="#/catalogue">Retour au catalogue</a></p>`;
    return;
  }

  const marchesParId = new Map(marches.map((m) => [m.id, m]));
  const { product, observations, lowest_observation: plusBas } = donnees;
  const zones = [...new Set(observations.map((o) => o.market_area))].sort((a, b) => a.localeCompare(b, 'fr'));
  const coordonneesDisponibles = observations.some((o) => aDesCoordonnees(marchesParId.get(o.market_id)));
  const etat = { tri: 'prix', zone: '', position: null };

  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur"><a class="lien" href="#/catalogue">Catalogue</a> · Comparaison</p>
      <h1>${escapeHtml(product.name)}</h1>
      <p class="lede">${escapeHtml(product.category_name)} · unité : ${escapeHtml(product.unit)} · ${observations.length} relevé${observations.length > 1 ? 's' : ''} approuvé${observations.length > 1 ? 's' : ''}</p>
    </header>

    ${
      plusBas
        ? `<div class="comparaison__tete surface">
            <div>
              <p class="page__sur">Le plus bas relevé approuvé</p>
              <p class="comparaison__prix">${formatFCFA(plusBas.price)} <span>/ ${escapeHtml(product.unit)}</span></p>
              <p class="releve__meta">${escapeHtml(plusBas.market_name)} · ${escapeHtml(plusBas.market_area)} · observé le ${formatDateHeure(plusBas.observed_at)}</p>
            </div>
            <a class="bouton bouton--secondaire" href="#/contribuer">Proposer un relevé</a>
          </div>`
        : `<div class="comparaison__tete surface">
            <div>
              <p class="page__sur">Aucun prix publié</p>
              <p class="releve__meta">Ce produit n'a pas encore de relevé approuvé. Vous en avez vu un en marché ? Proposez-le, il sera vérifié avant publication.</p>
            </div>
            <a class="bouton" href="#/contribuer">Proposer un relevé</a>
          </div>`
    }

    ${
      observations.length
        ? `<form class="filtres" data-zone="filtres">
            <div class="champ">
              <label for="tri">Trier par</label>
              <select id="tri">
                <option value="prix">Prix croissant</option>
                <option value="date">Relevé le plus récent</option>
                <option value="distance"${coordonneesDisponibles ? '' : ' disabled'}>Distance${coordonneesDisponibles ? '' : ' (position des marchés indisponible)'}</option>
              </select>
            </div>
            <div class="champ">
              <label for="zone">Zone</label>
              <select id="zone">
                <option value="">Toutes les zones</option>
                ${zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z)}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="bouton bouton--secondaire" data-action="geo">Autour de moi</button>
          </form>
          <p class="etat etat--chargement" data-zone="message" role="status" hidden></p>
          <p class="resultat__compte" data-zone="compte"></p>
          <div data-zone="liste" aria-live="polite"></div>`
        : ''
    }`;

  if (!observations.length) return;

  const selectTri = el.querySelector('#tri');
  const selectZone = el.querySelector('#zone');
  const boutonGeo = el.querySelector('[data-action="geo"]');
  const message = el.querySelector('[data-zone="message"]');
  const compte = el.querySelector('[data-zone="compte"]');
  const liste = el.querySelector('[data-zone="liste"]');

  const dire = (texte, erreur = false) => {
    message.hidden = !texte;
    message.className = `etat ${erreur ? 'etat--erreur' : 'etat--chargement'}`;
    message.textContent = texte;
  };

  function observationsAffichees() {
    const enrichies = observations
      .filter((o) => !etat.zone || o.market_area === etat.zone)
      .map((o) => {
        const marche = marchesParId.get(o.market_id);
        const distance = etat.position && aDesCoordonnees(marche) ? distanceKm(etat.position, marche) : null;
        return { ...o, distance };
      });
    const tri = {
      prix: (a, b) => a.price - b.price,
      date: (a, b) => b.observed_at.localeCompare(a.observed_at),
      distance: (a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity) || a.price - b.price,
    }[etat.tri];
    return enrichies.sort(tri);
  }

  function afficher() {
    const lignes = observationsAffichees();
    compte.textContent = `${lignes.length} relevé${lignes.length > 1 ? 's' : ''} affiché${lignes.length > 1 ? 's' : ''} sur ${observations.length}${etat.zone ? ` · zone ${etat.zone}` : ''}`;
    if (!lignes.length) {
      liste.innerHTML = '<p class="etat etat--vide" role="status">Aucun relevé dans cette zone.</p>';
      return;
    }
    liste.innerHTML = lignes
      .map((o) => {
        const photo = urlSure(o.photo_url);
        const labels = (o.reliability_labels ?? [])
          .map((l) => `<span class="badge badge--succes">${escapeHtml(LIBELLES_FIABILITE[l] ?? l)}</span>`)
          .join(' ');
        const estLePlusBas = o.id === plusBas?.id;
        return `<article class="releve${estLePlusBas ? ' releve--bas' : ''}">
          <div class="releve__prix">${formatFCFA(o.price)}<span> / ${escapeHtml(o.unit)}</span></div>
          <div class="releve__corps">
            <h2 class="releve__titre">${escapeHtml(o.market_name)}
              <span class="badge">${escapeHtml(o.market_area)}</span>
              ${Number.isFinite(o.distance) ? `<span class="badge badge--succes">à ${formatDistance(o.distance)}</span>` : ''}
              ${estLePlusBas ? '<span class="badge badge--live">le plus bas</span>' : ''}
            </h2>
            <p class="releve__meta">Observé le ${formatDateHeure(o.observed_at)} ${badgeFraicheur(o.observed_at)}</p>
            <p class="releve__meta">Source : ${escapeHtml(o.source_note)}${o.contributor_username ? ` · proposé par ${escapeHtml(o.contributor_username)}` : ''}</p>
            <div class="releve__labels">${labels}${photo ? `<a class="badge" href="${escapeHtml(photo)}" target="_blank" rel="noopener">Voir la photo</a>` : ''}</div>
          </div>
        </article>`;
      })
      .join('');
  }

  async function localiser() {
    if (!coordonneesDisponibles) {
      dire("L'API ne fournit pas encore la position des marchés : le tri par distance est indisponible.", true);
      return;
    }
    boutonGeo.disabled = true;
    dire('Localisation en cours…');
    try {
      etat.position = await obtenirPosition();
      etat.tri = 'distance';
      selectTri.value = 'distance';
      dire('');
    } catch (err) {
      dire(err.message, true);
      if (etat.tri === 'distance') {
        etat.tri = 'prix';
        selectTri.value = 'prix';
      }
    } finally {
      boutonGeo.disabled = false;
    }
    afficher();
  }

  selectTri.addEventListener('change', () => {
    etat.tri = selectTri.value;
    if (etat.tri === 'distance' && !etat.position) return localiser();
    dire('');
    afficher();
  });

  selectZone.addEventListener('change', () => {
    etat.zone = selectZone.value;
    afficher();
  });

  boutonGeo.addEventListener('click', localiser);

  afficher();
}
