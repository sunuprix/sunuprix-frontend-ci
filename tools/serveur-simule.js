// Serveur simulé du contrat d'API SunuPrix — reproduit le backend réel (sunuprix/sunuprix-backend-ci,
// src/main.py) : connexion `{ username_or_email, password }` répondant seulement un JWT, relevés avec
// `product` / `market` / `area` / `reliability`, contribution en JSON, pas de photo, agrégats absents.
// Une seule implémentation, utilisée par :
//   - les tests, derrière un faux `fetch` (tests/faux-fetch.js) : ils exercent donc le vrai client http.js ;
//   - `npm run api:demo`, qui l'expose en vrai HTTP sur le port 8000 pour travailler sans backend.
const JOUR = 86_400_000;

/** Comptes du serveur de démonstration (jamais dans le vrai backend). */
export const UTILISATEURS = [
  { id: 1, username: 'contributeur.demo', email: 'contributeur.demo@example.com', password: 'demo1234', role: 'CONTRIBUTOR' },
  { id: 2, username: 'admin.demo', email: 'admin.demo@example.com', password: 'demo1234', role: 'ADMIN' },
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
  { id: 1, name: 'Marché Sandaga', area: 'Dakar Plateau', zone: 'Dakar', active: true, latitude: 14.6708, longitude: -17.4381 },
  { id: 2, name: 'Marché Tilène', area: 'Médina, Dakar', zone: 'Dakar', active: true, latitude: 14.679, longitude: -17.448 },
  { id: 3, name: 'Marché Castors', area: 'Dakar', zone: 'Dakar', active: true, latitude: 14.7247, longitude: -17.457 },
  { id: 4, name: 'Marché Thiaroye', area: 'Pikine', zone: 'Pikine', active: true, latitude: 14.753, longitude: -17.39 },
  { id: 5, name: 'Marché Central de Thiès', area: 'Thiès', zone: 'Thiès', active: true, latitude: 14.791, longitude: -16.925 },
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

// [produit, marché, prix FCFA, il y a N jours, statut A/P/R, source]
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
  [4, 2, 150, 1, 'R', 'Observation directe'],
  [5, 1, 1200, 2, 'A', 'Affichage sur l’étal'], [5, 4, 1150, 20, 'A', 'Observation directe'],
  [5, 2, 1180, 0, 'P', 'Ticket de caisse'],
  [6, 1, 700, 4, 'A', 'Affichage sur l’étal'], [6, 2, 675, 9, 'A', 'Observation directe'],
  [6, 3, 690, 45, 'A', 'Ticket de caisse'], [6, 4, 700, 1, 'P', 'Affichage sur l’étal'],
  [7, 1, 2500, 6, 'A', 'Ticket de caisse'], [7, 3, 2400, 11, 'A', 'Affichage sur l’étal'],
  [7, 5, 2600, 3, 'R', 'Observation directe'],
  [8, 2, 450, 2, 'A', 'Observation directe'], [8, 4, 400, 5, 'A', 'Observation directe'],
  [8, 5, 375, 60, 'A', 'Affichage sur l’étal'], [8, 1, 480, 0, 'P', 'Observation directe'],
  [9, 1, 550, 3, 'A', 'Affichage sur l’étal'], [9, 3, 500, 14, 'A', 'Observation directe'],
  [9, 4, 525, 2, 'R', 'Observation directe'],
  [10, 2, 800, 1, 'A', 'Observation directe'], [10, 4, 700, 4, 'A', 'Observation directe'],
  [10, 5, 650, 2, 'P', 'Affichage sur l’étal'],
  [11, 4, 1500, 1, 'A', 'Observation directe'],
  [11, 2, 1800, 8, 'R', 'Observation directe'],
  [11, 1, 1700, 3, 'P', 'Observation directe'],
  [12, 3, 100, 30, 'R', 'Observation directe'],
  [12, 1, 90, 0, 'P', 'Affichage sur l’étal'],
];
const STATUTS = { A: 'APPROVED', P: 'PENDING', R: 'REJECTED' };

const json = (status, body) => ({ status, body });
const erreur = (status, detail) => json(status, { detail });

const b64url = (texte) =>
  Buffer.from(texte, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlDecode = (texte) =>
  Buffer.from(String(texte).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

/** JWT factice mais lisible : le front en lit `sub` et `role`, comme avec le vrai backend. */
const jetonDe = (user) => `entete.${b64url(JSON.stringify({ sub: String(user.id), role: user.role }))}.signature`;
const idDuJeton = (token) => {
  const partie = String(token ?? '').split('.')[1];
  if (!partie) return NaN;
  try {
    return Number(JSON.parse(b64urlDecode(partie)).sub);
  } catch {
    return NaN;
  }
};

export const normaliser = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .trim();

/**
 * Crée une instance du serveur simulé, avec son propre état en mémoire.
 * Options :
 *   - maintenant : horodatage de référence des relevés de démonstration ;
 *   - pannes : { '/products': 500 } pour forcer l'échec d'une route.
 */
export function creerBackend({ maintenant = Date.now(), pannes = {} } = {}) {
  let releves = [];
  let prochainId = 1;
  // Copie par instance : un compte créé via /auth/register ne fuit pas dans les autres backends.
  let utilisateurs = UTILISATEURS.map((u) => ({ ...u }));
  let prochainUtilisateurId = UTILISATEURS.length + 1;

  function remiseAZero() {
    utilisateurs = UTILISATEURS.map((u) => ({ ...u }));
    prochainUtilisateurId = UTILISATEURS.length + 1;
    releves = BRUT.map(([product_id, market_id, price, jours, s, source_note], i) => {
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
        status: STATUTS[s],
      };
    });
    prochainId = releves.length + 1;
  }
  remiseAZero();

  const trouver = (liste, id) => liste.find((x) => x.id === Number(id));
  const approuves = () => releves.filter((r) => r.status === 'APPROVED');

  function utilisateurCourant(token, rolesAutorises) {
    const user = trouver(utilisateurs, idDuJeton(token));
    if (!user) return { erreur: erreur(401, 'Token invalide ou expiré') };
    if (rolesAutorises && !rolesAutorises.includes(user.role)) {
      return { erreur: erreur(403, 'Accès administrateur requis') };
    }
    return { user };
  }

  /** Même forme que `_record_out` du backend réel. */
  function vueReleve(r) {
    const p = trouver(PRODUITS, r.product_id);
    const m = trouver(MARCHES, r.market_id);
    const age = Math.max(0, Math.floor((Date.now() - new Date(r.observed_at).getTime()) / JOUR));
    return {
      id: r.id,
      product_id: p.id,
      market_id: m.id,
      contributor_id: r.contributor_id,
      product: p.name,
      market: m.name,
      area: m.area,
      zone: m.zone,
      price: r.price,
      unit: p.unit,
      observed_at: r.observed_at,
      source_note: r.source_note,
      status: r.status,
      created_at: r.created_at,
      reliability: age <= 7 ? 'FRESH' : age <= 30 ? 'RECENT' : 'STALE',
      age_days: age,
    };
  }

  const routes = {
    'GET /categories': () => json(200, CATEGORIES),
    'GET /markets': () => json(200, MARCHES.filter((m) => m.active)),

    'GET /products': ({ search }) => {
      const category_id = search.get('category_id');
      const q = normaliser(search.get('q') ?? '');
      const actifs = PRODUITS.filter((p) => p.active);
      return json(
        200,
        actifs.filter((p) => (!category_id || p.category_id === Number(category_id)) && (!q || normaliser(p.name).includes(q))),
      );
    },

    'GET /prices': ({ search }) => {
      const product_id = search.get('product_id');
      const market_id = search.get('market_id');
      const limit = Number(search.get('limit')) || 100;
      return json(
        200,
        approuves()
          .filter((r) => (!product_id || r.product_id === Number(product_id)) && (!market_id || r.market_id === Number(market_id)))
          .sort((a, b) => b.observed_at.localeCompare(a.observed_at))
          .slice(0, limit)
          .map(vueReleve),
      );
    },

    'GET /prices/search': ({ search }) => {
      const q = String(search.get('q') ?? '').trim();
      if (!q) return erreur(422, 'Le terme de recherche ne peut pas être vide');
      const terme = normaliser(q);
      const results = PRODUITS.filter((p) => p.active && normaliser(p.name).includes(terme)).map((p) => {
        const observations = approuves()
          .filter((r) => r.product_id === p.id)
          .sort((a, b) => a.price - b.price)
          .map(vueReleve);
        return {
          product: { id: p.id, name: p.name, unit: p.unit },
          observations,
          lowest_observation: observations[0] ?? null,
        };
      });
      return json(200, { query: q, results });
    },

    // Même contrat que le backend réel (src/schemas.py UserCreate + UserOut, rôle CONTRIBUTOR imposé).
    'POST /auth/register': ({ corps }) => {
      const username = String(corps?.username ?? '').trim();
      const email = String(corps?.email ?? '').trim().toLowerCase();
      const password = String(corps?.password ?? '');
      if (!/^[A-Za-z0-9_.-]{3,60}$/.test(username)) return erreur(422, 'Identifiant invalide (3 à 60 caractères)');
      const [local, domaine] = email.split('@');
      if (!local || !domaine?.includes('.') || email.startsWith('@') || email.endsWith('@')) {
        return erreur(422, 'Adresse email invalide');
      }
      if (password.length < 8) return erreur(422, 'Le mot de passe doit contenir au moins 8 caractères');
      if (utilisateurs.some((u) => u.username === username || u.email === email)) {
        return erreur(409, 'Username ou email déjà utilisé');
      }
      const user = { id: prochainUtilisateurId++, username, email, password, role: 'CONTRIBUTOR' };
      utilisateurs.push(user);
      return json(201, {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        created_at: new Date().toISOString(),
      });
    },

    'POST /auth/login': ({ corps }) => {
      const identifiant = String(corps?.username_or_email ?? corps?.username ?? '').trim();
      const user = utilisateurs.find((u) => u.username === identifiant && u.password === corps?.password);
      if (!user) return erreur(401, 'Identifiants incorrects');
      // Comme le backend réel : ni `user`, ni rôle dans la réponse.
      return json(200, { access_token: jetonDe(user), token_type: 'bearer', expires_in: 8 * 3600 });
    },

    'GET /me/prices': ({ token }) => {
      const { user, erreur: echec } = utilisateurCourant(token, ['CONTRIBUTOR', 'ADMIN']);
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
          .map((r) => ({ ...vueReleve(r), contributor_username: trouver(utilisateurs, r.contributor_id)?.username ?? null }))
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      );
    },

    'POST /prices': ({ token, corps }) => {
      const { user, erreur: echec } = utilisateurCourant(token, ['CONTRIBUTOR', 'ADMIN']);
      if (echec) return echec;
      const produit = trouver(PRODUITS, corps?.product_id);
      const marche = trouver(MARCHES, corps?.market_id);
      if (!produit || !produit.active) return erreur(422, 'Produit inconnu ou inactif');
      if (!marche || !marche.active) return erreur(422, 'Marché inconnu ou inactif');
      const price = Number(corps?.price);
      if (!(price > 0)) return erreur(422, 'Le prix doit être strictement positif.');
      const observed = new Date(corps?.observed_at);
      if (Number.isNaN(observed.getTime()) || observed.getTime() > Date.now()) {
        return erreur(422, "La date d'observation est invalide ou dans le futur.");
      }
      const doublon = releves.some(
        (r) =>
          r.product_id === produit.id &&
          r.market_id === marche.id &&
          r.contributor_id === user.id &&
          r.price === price &&
          r.observed_at.slice(0, 10) === observed.toISOString().slice(0, 10),
      );
      if (doublon) return erreur(409, 'Doublon potentiel : observation déjà soumise');
      const r = {
        id: prochainId++,
        product_id: produit.id,
        market_id: marche.id,
        contributor_id: user.id,
        price,
        observed_at: observed.toISOString(),
        created_at: new Date().toISOString(),
        source_note: String(corps?.source_note ?? '').trim(),
        status: 'PENDING',
      };
      releves.push(r);
      return json(201, {
        id: r.id,
        status: 'PENDING',
        message: 'Observation soumise; elle sera visible après modération.',
        anomaly_flag: false,
      });
    },
  };

  function decider(id, status, reason, token) {
    const { erreur: echec } = utilisateurCourant(token, ['ADMIN']);
    if (echec) return echec;
    const r = trouver(releves, id);
    if (!r) return erreur(404, 'Observation introuvable');
    if (r.status !== 'PENDING') return erreur(409, "Cette observation n'est plus en attente");
    r.status = status;
    return json(200, { id: r.id, status: r.status, message: status === 'APPROVED' ? 'Observation approuvée' : 'Observation rejetée' });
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
      if (!p || !p.active) return erreur(404, 'Produit introuvable');
      const observations = approuves()
        .filter((r) => r.product_id === p.id)
        .map(vueReleve)
        .sort((a, b) => a.price - b.price || b.observed_at.localeCompare(a.observed_at));
      return json(200, {
        product: { id: p.id, name: p.name, unit: p.unit },
        observations,
        lowest_observation: observations[0] ?? null,
        notice: 'Prix observés et datés; ils ne garantissent pas le prix actuel.',
      });
    }

    const moderation = path.match(/^\/admin\/prices\/(\d+)\/(approve|reject)$/);
    if (moderation && method === 'POST') {
      if (moderation[2] === 'reject') {
        const motif = String(corps?.reason ?? '').trim();
        if (motif.length < 2) return erreur(422, 'Le motif de refus est obligatoire.');
        return decider(moderation[1], 'REJECTED', motif, token);
      }
      return decider(moderation[1], 'APPROVED', null, token);
    }

    const handler = routes[`${method} ${path}`];
    return handler ? handler({ search, token, corps }) : erreur(404, 'Not Found');
  }

  return { traiter, remiseAZero, UTILISATEURS: utilisateurs };
}
