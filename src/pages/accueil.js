import '../styles/accueil.css';
import { api } from '../api/interface.js';
import { etatChargement, etatErreur, etatVide } from '../components/etats.js';
import { escapeHtml, formatDate, formatFCFA } from '../utils/format.js';
import { estAncien } from '../utils/fraicheur.js';

export async function render(el) {
  el.innerHTML = `
  <div class="accueil">
    <section class="hero">
      <p class="page__sur">Prix des marchés sénégalais</p>
      <h1>Comparez les prix avant de vous déplacer.</h1>
      <p class="lede">Des relevés datés, situés et sourcés, vérifiés avant publication. Consultation libre, sans compte, en FCFA.</p>
      <div class="boutons">
        <a class="bouton" href="#/catalogue">Voir le catalogue</a>
        <a class="bouton bouton--secondaire" href="#/recherche">Rechercher un produit</a>
      </div>
    </section>

    <section class="section" aria-label="Chiffres clés">
      <dl class="stats" data-zone="stats">
        <div><dt>Produits suivis</dt><dd>…</dd></div>
        <div><dt>Marchés couverts</dt><dd>…</dd></div>
        <div><dt>Relevés approuvés</dt><dd>…</dd></div>
        <div><dt>Compte requis pour consulter</dt><dd>0</dd></div>
      </dl>
    </section>

    <section class="section">
      <div class="section__tete">
        <div>
          <h2>Derniers prix publiés</h2>
          <p class="section__note">Prix observé à une date donnée, non garanti actuel.</p>
        </div>
        <a class="lien" href="#/catalogue">Tout le catalogue</a>
      </div>
      <div data-zone="apercu"></div>
    </section>

    <section class="section">
      <h2>Comment ça marche</h2>
      <div class="etapes">
        <article class="etape">
          <span class="etape__num" aria-hidden="true">1</span>
          <h3>Consultez</h3>
          <p>Parcourez le catalogue par catégorie : unité, marchés couverts et plus bas relevé récent.</p>
        </article>
        <article class="etape">
          <span class="etape__num" aria-hidden="true">2</span>
          <h3>Comparez</h3>
          <p>Ouvrez un produit pour voir les prix marché par marché, triés du plus bas au plus haut, avec la date et la source.</p>
        </article>
        <article class="etape">
          <span class="etape__num" aria-hidden="true">3</span>
          <h3>Contribuez</h3>
          <p>Proposez un prix observé, avec sa date et sa source. Un administrateur le vérifie avant publication.</p>
        </article>
      </div>
    </section>

    <section class="section">
      <h2>Un accès par profil</h2>
      <div class="profils">
        <article class="profil">
          <h3>Visiteur</h3>
          <p>Consultez le catalogue et comparez les relevés sans créer de compte.</p>
          <ul><li>Sans compte</li><li>Fraîcheur des relevés affichée</li></ul>
        </article>
        <article class="profil">
          <h3>Contributeur</h3>
          <p>Proposez un prix observé et suivez le statut de vos contributions.</p>
          <ul><li>Photo facultative</li><li>Statut et motif de refus</li></ul>
        </article>
        <article class="profil">
          <h3>Administrateur</h3>
          <p>Examinez la file d'attente et décidez de publier ou de refuser un relevé.</p>
          <ul><li>Alertes d'écart</li><li>Décision tracée</li></ul>
        </article>
      </div>
    </section>

    <section class="section section--fin">
      <div class="appel">
        <div>
          <h2>Vous avez vu un prix en marché ?</h2>
          <p class="section__note">Chaque relevé est contrôlé puis validé par un administrateur avant d'apparaître au catalogue.</p>
        </div>
        <a class="bouton" href="#/contribuer">Proposer un relevé</a>
      </div>
    </section>
  </div>`;

  chargerAccueil(el.querySelector('[data-zone="stats"]'), el.querySelector('[data-zone="apercu"]'));
}

/** Un seul chargement alimente les chiffres clés ET l'aperçu (évite de doubler les appels). */
async function chargerAccueil(dl, zoneApercu) {
  const valeurs = dl.querySelectorAll('dd');
  zoneApercu.innerHTML = etatChargement();
  try {
    const [produits, marches] = await Promise.all([api.getProducts(), api.getMarkets()]);
    valeurs[0].textContent = produits.length;
    valeurs[1].textContent = marches.length;
    valeurs[2].textContent = produits.reduce((s, p) => s + (p.approved_count ?? 0), 0);

    const avecReleve = produits.filter((p) => p.lowest_observation);
    if (!avecReleve.length) {
      zoneApercu.innerHTML = etatVide('Aucun relevé approuvé pour le moment.');
      return;
    }
    afficherApercu(zoneApercu, produits);
  } catch (err) {
    for (const dd of [...valeurs].slice(0, 3)) dd.textContent = '—';
    zoneApercu.innerHTML = etatErreur(err?.message);
    zoneApercu
      .querySelector('[data-action="reessayer"]')
      .addEventListener('click', () => chargerAccueil(dl, zoneApercu));
  }
}

function afficherApercu(zone, produits) {
  const lignes = produits
    .filter((p) => p.lowest_observation)
    // « Derniers prix publiés » : le plus récent d'abord, pas le plus observé.
    .sort((a, b) => b.lowest_observation.observed_at.localeCompare(a.lowest_observation.observed_at))
    .slice(0, 6)
    .map((p) => {
      const o = p.lowest_observation;
      const fraicheur = estAncien(o.observed_at)
        ? '<span class="badge badge--alerte">ancien relevé</span>'
        : '<span class="badge badge--succes">récent</span>';
      return `<tr>
        <td><a class="lien" href="#/comparer/${p.id}">${escapeHtml(p.name)}</a><span class="cellule__detail">${escapeHtml(p.unit)}</span></td>
        <td class="nombre">${formatFCFA(o.price)}</td>
        <td class="masquer-mobile">${escapeHtml(o.market_name)}</td>
        <td class="cellule-date">${formatDate(o.observed_at)} ${fraicheur}</td>
      </tr>`;
    })
    .join('');
  zone.innerHTML = `<div class="tableau-conteneur"><table>
    <caption class="sr-only">Plus bas relevé approuvé par produit</caption>
    <thead><tr><th scope="col">Produit</th><th scope="col" class="th-nombre">Plus bas</th><th scope="col" class="masquer-mobile">Marché</th><th scope="col">Date</th></tr></thead>
    <tbody>${lignes}</tbody></table></div>`;
}
