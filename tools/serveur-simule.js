// Serveur simulé du contrat d'API SunuPrix (docs/API.md).
// Une seule implémentation du contrat, utilisée par :
//   - les tests, derrière un faux `fetch` (tests/faux-fetch.js) : ils exercent donc le vrai client http.js ;
//   - `npm run api:demo`, qui l'expose en vrai HTTP sur le port 8000 pour travailler sans backend.
// Les réponses reproduisent celles du backend FastAPI : les tables sont brutes, les agrégats du
// catalogue ne sont PAS fournis (c'est au client de les calculer, cf. src/api/http.js).
const JOUR = 86_400_000;

const PHOTO_FICTIVE =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="100%" height="100%" fill="#e7ecef"/>' +
      '<text x="50%" y="50%" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#445">Photo fictive</text></svg>',
  );

/** Comptes du serveur de démonstration (jamais dans le vrai backend). */
export const UTILISATEURS = [
  { id: 1, username: 'contributeur.demo', password: 'demo1234', role: 'CONTRIBUTOR' },
  { id: 2, username: 'admin.demo', password: 'demo1234', role: 'ADMIN' },
];

const CATEGORIES = [
  { id: 1, name: 'Céréales' },
  { id: 2, name: 'Huiles' },
  { id: 3, name: 'Épicerie' },
  { id: 4, name: 'Légumes' },
  { id: 5, name: 'Produits laitiers' },
  { id: 6, name: 'Poissons et viandes' },
];

// `latitude` / `longitude` sont facultatives dans le contrat.
const MARCHES = [
  { id: 1, name: 'Marché Sandaga', area: 'Dakar Plateau', active: true, latitude: 14.6708, longitude: -17.4381 },
  { id: 2, name: 'Marché Tilène', area: 'Médina, Dakar', active: true, latitude: 14.679, longitude: -17.448 },
  { id: 3, name: 'Marché Castors', area: 'Dakar', active: true, latitude: 14.7247, longitude: -17.457 },
  { id: 4, name: 'Marché Thiaroye', area: 'Pikine', active: true, latitude: 14.753, longitude: -17.39 },
  { id: 5, name: 'Marché Central de Thiès', area: 'Thiès', active: true, latitude: 14.791, longitude: -16.925 },
];

// Table `products` du cahier §12 : ni nom de catégorie, ni compteurs, ni plus bas prix.
const PRODUITS = [
  { id: 1, name: 'Riz brisé parfumé', category_id: 1, unit: 'kg', active: true },
  { id: 2, name: 'Riz local de la vallée', category_id: 1, unit: 'kg', active: true },
  { id: 3, name: 'Mil', category_id: 1, unit: 'kg', active: true },
  { id: 4, name: "Huile d'arachide", category_id: 2, unit: 'litre', active: true },
  { id: 5, name: 'Huile végétale', category_id: 2, unit: 'litre', active: true },
  { id: 6, name: 'Sucre en poudre', category_id: 3, unit: 'kg', active: true },
  { id: 7, name: 'Lait en poudre 400 g', category_id: 5, unit: 'paquet', active: true },
  { id: 8, name: 'Oignon', category_id: 4, unit: 'kg', active: true },
  { id: 9, name: 'Pomme de terre', category_id: 4, unit: 'kg', active: true },
  { id: 10, name: 'Tomate', category_id: 4, unit: 'kg', active: true },
  { id: 11, name: 'Poisson yaboye', category_id: 6, unit: 'kg', active: true },
  { id: 12, name: 'Œuf', category_id: 3, unit: 'pièce', active: true },
];

// [produit, marché, prix FCFA, il y a N jours, statut A/P/R, source, motif de refus]
const BRUT = [
  [1, 1, 650, 3, 'A', 'Affichage sur l’étal'], [1, 2, 600, 5, 'A', 'Ticket de caisse'],
  [1, 3, 625, 12, 'A', 'Observation directe'], [1, 4, 575, 40, 'A', 'Observation directe'],
  [1, 5, 610, 2, 'P', 'Affichage sur l’étal'],
  [2, 1, 500, 8, 'A', 'Observation directe'], [2, 4, 450, 6, 'A', 'Affichage sur l’étal'],
  [2, 5, 900, 1, 'P', 'Observation directe'],
  [3, 2, 400, 10, 'A', 'Observation directe'], [3, 5, 350, 4, 'A', 'Affichage sur l’étal'],
  [3, 1, 425, 1, 'P', 'Observation directe'],
  [4, 1, 1500, 7, 'A', 'Ticket de caisse'], [4, 3, 1450, 15, 'A', 'Observation directe'],
  [4, 5, 1400, 35, 'A', 'Affichage sur l’étal'],
  [4, 2, 150, 1, 'R', 'Observation directe', 'Prix incohérent : 150 FCFA le litre ressemble à une erreur de saisie.'],
  [5, 1, 1200, 2, 'A', 'Affichage sur l’étal'], [5, 4, 1150, 20, 'A', 'Observation directe'],
  [5, 2, 1180, 0, 'P', 'Ticket de caisse'],
  [6, 1, 700, 4, 'A', 'Affichage sur l’étal'], [6, 2, 675, 9, 'A', 'Observation directe'],
  [6, 3, 690, 45, 'A', 'Ticket de caisse'], [6, 4, 700, 1, 'P', 'Affichage sur l’étal'],
  [7, 1, 2500, 6, 'A', 'Ticket de caisse'], [7, 3, 2400, 11, 'A', 'Affichage sur l’étal'],
  [7, 5, 2600, 3, 'R', 'Observation directe', 'Photo illisible : marque et format non identifiables.'],
  [8, 2, 450, 2, 'A', 'Observation directe'], [8, 4, 400, 5, 'A', 'Observation directe'],
  [8, 5, 375, 60, 'A', 'Affichage sur l’étal'], [8, 1, 480, 0, 'P', 'Observation directe'],
  [9, 1, 550, 3, 'A', 'Affichage sur l’étal'], [9, 3, 500, 14, 'A', 'Observation directe'],
  [9, 4, 525, 2, 'R', 'Observation directe', 'Doublon d’un relevé déjà enregistré.'],
  [10, 2, 800, 1, 'A', 'Observation directe'], [10, 4, 700, 4, 'A', 'Observation directe'],
  [10, 5, 650, 2, 'P', 'Affichage sur l’étal'],
  [11, 4, 1500, 1, 'A', 'Observation directe'],
  [11, 2, 1800, 8, 'R', 'Observation directe', 'Marché non cohérent avec la photo.'],
  [11, 1, 1700, 3, 'P', 'Observation directe'],
  [12, 3, 100, 30, 'R', 'Observation directe', 'Date d’observation douteuse.'],
  [12, 1, 90, 0, 'P', 'Affichage sur l’étal'],
];
const STATUTS = { A: 'APPROVED', P: 'PENDING', R: 'REJECTED' };

const json = (status, body) => ({ status, body });
const erreur = (status, detail) => json(status, { detail });

/**
 * Crée une instance du serveur simulé, avec son propre état en mémoire.
 * Options :
 *   - maintenant : horodatage de référence des relevés de démonstration ;
 *   - recherche : false pour simuler un backend sans `GET /prices/search` (404) ;
 *   - pannes : { '/products': 500 } pour forcer l'échec d'une route.
 */
export function creerBackend({ maintenant = Date.now(), recherche = true, pannes = {} } = {}) {
  let releves = [];
  let prochainId = 1;

  function remiseAZero() {
    releves = BRUT.map(([product_id, market_id, price, jours, s, source_note, reason], i) => {
      const observed = maintenant - jours * JOUR - 2 * 3_600_000;
      return {
        id: i + 1,
        product_id,
        market_id,
        contributor_id: 1,
        price,
        observed_at: new Date(observed).toISOString(),
        created_at: new Date(observed + 3_600_000).toISOString(),
        source_note,
        photo_url: s === 'P' && i % 2 === 0 ? PHOTO_FICTIVE : null,
        status: STATUTS[s],
        reason: reason ?? null,
      };
    });
    prochainId = releves.length + 1;
  }
  remiseAZero();

  const trouver = (liste, id) => liste.find((x) => x.id === Number(id));
  const approuves = () => releves.filter((r) => r.status === 'APPROVED');

  function utilisateurCourant(token, rolesAutorises) {
    const id = Number(String(token || '').replace('demo-token-', ''));
    const user = trouver(UTILISATEURS, id);
    if (!user) return { erreur: erreur(401, 'Session expirée ou identifiants invalides. Veuillez vous connecter.') };
    if (rolesAutorises && !rolesAutorises.includes(user.role)) {
      return { erreur: erreur(403, "Vous n'avez pas les droits pour cette action.") };
    }
    return { user };
  }

  function vueReleve(r) {
    const p = trouver(PRODUITS, r.product_id);
    const m = trouver(MARCHES, r.market_id);
    const autres = approuves().filter((o) => o.product_id === r.product_id && o.id !== r.id);
    const labels = [];
    if (r.status === 'APPROVED' && autres.some((o) => Math.abs(o.price - r.price) / r.price <= 0.1)) labels.push('CORROBORE');
    if (r.photo_url) labels.push('PHOTO');
    return {
      id: r.id,
      product_id: p.id,
      product_name: p.name,
      unit: p.unit,
      market_id: m.id,
      market_name: m.name,
      market_area: m.area,
      price: r.price,
      observed_at: r.observed_at,
      source_note: r.source_note,
      photo_url: r.photo_url,
      status: r.status,
      reason: r.reason,
      contributor_username: trouver(UTILISATEURS, r.contributor_id)?.username ?? null,
      created_at: r.created_at,
      reliability_labels: labels,
    };
  }

  // Écart de plus de 30 % avec la moyenne des relevés APPROVED du même produit (seuil de démonstration).
  function alertes(r) {
    const obs = approuves().filter((o) => o.product_id === r.product_id);
    if (!obs.length) return ['Aucun relevé approuvé pour comparer'];
    const moyenne = obs.reduce((s, o) => s + o.price, 0) / obs.length;
    return Math.abs(r.price - moyenne) / moyenne > 0.3 ? ['Écart inhabituel avec les relevés récents'] : [];
  }

  const routes = {
    'GET /categories': () => json(200, CATEGORIES),
    'GET /markets': () => json(200, MARCHES),

    'GET /products': ({ search }) => {
      const category_id = search.get('category_id');
      return json(200, PRODUITS.filter((p) => !category_id || p.category_id === Number(category_id)));
    },

    'GET /prices': ({ search }) => {
      const product_id = search.get('product_id');
      const market_id = search.get('market_id');
      return json(
        200,
        approuves()
          .filter((r) => (!product_id || r.product_id === Number(product_id)) && (!market_id || r.market_id === Number(market_id)))
          .map(vueReleve),
      );
    },

    'GET /prices/search': ({ search }) => {
      if (!recherche) return erreur(404, 'Not Found');
      const q = search.get('q');
      const category_id = search.get('category_id');
      if (!String(q ?? '').trim()) return erreur(422, 'Saisissez au moins un caractère.');
      const terme = normaliser(q);
      return json(
        200,
        PRODUITS.filter((p) => normaliser(p.name).includes(terme) && (!category_id || p.category_id === Number(category_id))),
      );
    },

    'POST /auth/login': ({ corps }) => {
      const user = UTILISATEURS.find((u) => u.username === corps?.username && u.password === corps?.password);
      if (!user) return erreur(401, 'Identifiant ou mot de passe incorrect.');
      return json(200, {
        access_token: `demo-token-${user.id}`,
        token_type: 'bearer',
        user: { id: user.id, username: user.username, role: user.role },
      });
    },

    'GET /me/prices': ({ token }) => {
      const { user, erreur: echec } = utilisateurCourant(token, ['CONTRIBUTOR']);
      if (echec) return echec;
      return json(
        200,
        releves
          .filter((r) => r.contributor_id === user.id)
          .map(vueReleve)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );
    },

    'GET /admin/prices/pending': ({ token }) => {
      const { erreur: echec } = utilisateurCourant(token, ['ADMIN']);
      if (echec) return echec;
      return json(
        200,
        releves
          .filter((r) => r.status === 'PENDING')
          .map((r) => ({ ...vueReleve(r), alerts: alertes(r) }))
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      );
    },

    'POST /prices': ({ token, corps }) => {
      const { user, erreur: echec } = utilisateurCourant(token, ['CONTRIBUTOR']);
      if (echec) return echec;
      const champ = (k) => corps?.get?.(k);
      const price = Number(champ('price'));
      const observed = new Date(champ('observed_at'));
      if (!trouver(PRODUITS, champ('product_id')) || !trouver(MARCHES, champ('market_id'))) {
        return erreur(422, 'Produit ou marché inconnu.');
      }
      if (!(price > 0)) return erreur(422, 'Le prix doit être strictement positif.');
      if (Number.isNaN(observed.getTime()) || observed.getTime() > Date.now()) {
        return erreur(422, "La date d'observation est invalide ou dans le futur.");
      }
      const doublon = releves.some(
        (r) =>
          r.product_id === Number(champ('product_id')) &&
          r.market_id === Number(champ('market_id')) &&
          r.contributor_id === user.id &&
          r.price === price &&
          r.observed_at.slice(0, 10) === observed.toISOString().slice(0, 10),
      );
      if (doublon) return erreur(409, 'Ce relevé semble déjà exister (doublon).');
      const photo = champ('photo');
      const r = {
        id: prochainId++,
        product_id: Number(champ('product_id')),
        market_id: Number(champ('market_id')),
        contributor_id: user.id,
        price,
        observed_at: observed.toISOString(),
        created_at: new Date().toISOString(),
        source_note: String(champ('source_note') ?? ''),
        photo_url: photo && photo.size ? PHOTO_FICTIVE : null,
        status: 'PENDING',
        reason: null,
      };
      releves.push(r);
      return json(201, { id: r.id, status: 'PENDING', message: 'Relevé enregistré, en attente de validation.' });
    },
  };

  function decider(id, status, reason, token) {
    const { erreur: echec } = utilisateurCourant(token, ['ADMIN']);
    if (echec) return echec;
    const r = trouver(releves, id);
    if (!r) return erreur(404, 'Relevé introuvable.');
    if (r.status !== 'PENDING') return erreur(409, 'Ce relevé a déjà été modéré.');
    r.status = status;
    r.reason = reason ?? null;
    return json(200, { id: r.id, status: r.status, reason: r.reason });
  }

  /**
   * Traite une requête comme le ferait FastAPI.
   * { method, path, search: URLSearchParams, token, corps } -> { status, body }
   */
  function traiter({ method, path, search = new URLSearchParams(), token = null, corps } = {}) {
    const panne = pannes[path];
    if (panne) return erreur(panne, 'Erreur interne du serveur.');

    const comparer = path.match(/^\/prices\/compare\/(\d+)$/);
    if (comparer && method === 'GET') {
      const p = trouver(PRODUITS, comparer[1]);
      if (!p) return erreur(404, 'Produit introuvable.');
      const observations = approuves()
        .filter((r) => r.product_id === p.id)
        .map(vueReleve)
        .sort((a, b) => a.price - b.price);
      return json(200, { product: p, observations, lowest_observation: observations[0] ?? null });
    }

    const moderation = path.match(/^\/admin\/prices\/(\d+)\/(approve|reject)$/);
    if (moderation && method === 'POST') {
      if (moderation[2] === 'reject') {
        const motif = String(corps?.reason ?? '').trim();
        if (!motif) return erreur(422, 'Le motif de refus est obligatoire.');
        return decider(moderation[1], 'REJECTED', motif, token);
      }
      return decider(moderation[1], 'APPROVED', null, token);
    }

    const handler = routes[`${method} ${path}`];
    return handler ? handler({ search, token, corps }) : erreur(404, 'Not Found');
  }

  return { traiter, remiseAZero, UTILISATEURS };
}

export const normaliser = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .trim();
