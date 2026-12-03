import '../styles/accueil.css';
import { api } from '../api/interface.js';
import { etatChargement, etatErreur, etatVide } from '../components/etats.js';
import { escapeHtml, formatDate, formatFCFA } from '../utils/format.js';
import { estAncien } from '../utils/fraicheur.js';

export async function render(el) {
  el.innerHTML = `
  <div class="accueil">
    <section class="une" aria-labelledby="une-titre">
      <div class="une__scene">
        <div class="une__barre"><span>Marchés du Sénégal</span><span>FCFA</span></div>
        <div class="une__titrage">
          <p class="une__sur" lang="wo">Sunu prix · nos prix</p>
          <h1 id="une-titre"><span>Sunu</span><span>Prix</span></h1>
        </div>
        <ul class="une__etiquettes" data-zone="etiquettes" aria-label="Derniers relevés publiés"></ul>
        <div class="une__pied">
          <p>Comparez les prix observés avant de vous déplacer : relevés datés, situés et vérifiés.</p>
          <div class="boutons">
            <a class="bouton bouton--creme" href="#/catalogue">Voir le catalogue</a>
            <a class="bouton bouton--contour" href="#/recherche">Rechercher</a>
          </div>
        </div>
        <span class="une__indice" aria-hidden="true">Faites défiler</span>
      </div>
    </section>

    <div class="accueil__corps">
    <section class="presentation">
      <p class="page__sur">Consultation libre · sans compte · en FCFA</p>
      <h2>Comparez les prix avant de vous déplacer</h2>
      <p class="lede">Chaque prix affiché est un relevé daté, situé et sourcé, vérifié par un administrateur avant publication. Prix observé à une date donnée, non garanti actuel.</p>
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
          <ul><li>Date et source obligatoires</li><li>Statut et motif de refus</li></ul>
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
        <p class="appel__sur">Contribuer</p>
        <h2>Vous avez vu un prix en marché&nbsp;?</h2>
        <p class="section__note">Chaque relevé est contrôlé puis validé par un administrateur avant d'apparaître au catalogue.</p>
        <a class="bouton bouton--rouge" href="#/contribuer">Proposer un relevé</a>
      </div>
    </section>
    </div>
  </div>`;

  animerUne(el.querySelector('.une'));

  chargerAccueil(
    el.querySelector('[data-zone="stats"]'),
    el.querySelector('[data-zone="apercu"]'),
    el.querySelector('[data-zone="etiquettes"]'),
  );
}

/** Un seul chargement alimente les chiffres clés ET l'aperçu (évite de doubler les appels). */
async function chargerAccueil(dl, zoneApercu, etiquettes) {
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
    afficherEtiquettes(etiquettes, produits);
  } catch (err) {
    for (const dd of [...valeurs].slice(0, 3)) dd.textContent = '—';
    zoneApercu.innerHTML = etatErreur(err?.message);
    zoneApercu
      .querySelector('[data-action="reessayer"]')
      .addEventListener('click', () => chargerAccueil(dl, zoneApercu, etiquettes));
  }
}

/** Produits ayant un relevé, le plus récent d'abord (« derniers prix publiés », pas le plus observé). */
function plusRecents(produits, n) {
  return produits
    .filter((p) => p.lowest_observation)
    .sort((a, b) => b.lowest_observation.observed_at.localeCompare(a.lowest_observation.observed_at))
    .slice(0, n);
}

/** Étiquettes de la une : de vrais relevés de l'API, jamais de prix inventés. */
function afficherEtiquettes(ul, produits) {
  ul.innerHTML = plusRecents(produits, 5)
    .map((p, i) => {
      const o = p.lowest_observation;
      return `<li class="etiquette" style="--i:${i}">
        <a href="#/comparer/${p.id}">
          <span class="etiquette__nom">${escapeHtml(p.name)}</span>
          <span class="etiquette__prix">${formatFCFA(o.price)}</span>
          <span class="etiquette__meta">${escapeHtml(o.market_name)} · ${formatDate(o.observed_at)}</span>
        </a>
      </li>`;
    })
    .join('');
  ul.dispatchEvent(new Event('etiquettes'));
}

const borne = (v) => Math.min(1, Math.max(0, v));
const adoucir = (t) => 1 - (1 - t) ** 3;

/**
 * Une animée au défilement : les étiquettes de prix se posent une à une, le titre s'avance.
 * p = 0 en haut, 1 après 0,7 écran. Sans animation si l'utilisateur la refuse.
 */
function animerUne(une) {
  if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    une.classList.add('une--fixe');
    return;
  }
  const titre = une.querySelector('.une__titrage');
  const indice = une.querySelector('.une__indice');
  let attente = false;
  const peindre = () => {
    attente = false;
    if (!une.isConnected) {
      removeEventListener('scroll', planifier);
      removeEventListener('resize', planifier);
      return;
    }
    const p = borne(-une.getBoundingClientRect().top / (innerHeight * 0.7));
    titre.style.transform = `scale(${1 + 0.12 * adoucir(p)})`;
    indice.style.opacity = String(1 - borne(p * 4));
    une.querySelectorAll('.etiquette').forEach((li, i) => {
      const t = adoucir(borne((p - i * 0.15) / 0.22));
      li.style.opacity = String(t);
      li.style.transform = `translateY(${(1 - t) * 40}px) rotate(var(--r)) scale(${1.08 - 0.08 * t})`;
    });
  };
  function planifier() {
    if (!attente) {
      attente = true;
      requestAnimationFrame(peindre);
    }
  }
  addEventListener('scroll', planifier, { passive: true });
  addEventListener('resize', planifier);
  une.querySelector('[data-zone="etiquettes"]').addEventListener('etiquettes', planifier);
  peindre();
}

function afficherApercu(zone, produits) {
  const lignes = plusRecents(produits, 6)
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
