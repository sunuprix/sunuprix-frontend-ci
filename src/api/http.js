// Client réel : fetch vers l'API FastAPI (sunuprix-backend-ci), URL de base relative (/api) servie par
// nginx ou le proxy Vite. Le contrat de référence est docs/API.md ; il suit le backend réel :
//   - connexion : { username_or_email, password } -> { access_token, token_type, expires_in }
//     (le rôle est dans le JWT ; le backend ne renvoie pas d'objet `user`) ;
//   - relevés : `product` / `market` (noms), `area`, `unit`, `reliability`, pas de jointure à faire ;
//   - contribution : JSON (pas de multipart, le backend n'a pas de photo) ;
//   - le backend ne fournit pas les agrégats du catalogue : ils sont calculés ici.
// Les alias tolérants ci-dessous acceptent aussi les variantes déjà vues côté démonstrateur.
import { getToken } from './session.js';

const BASE = '/api';

export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const MESSAGES = {
  400: 'Requête invalide.',
  401: 'Session expirée ou identifiants invalides. Veuillez vous connecter.',
  403: "Vous n'avez pas les droits pour cette action.",
  404: 'Élément introuvable.',
  409: 'Ce relevé semble déjà exister (doublon).',
  413: 'Fichier trop volumineux.',
  422: 'Certaines informations sont invalides.',
};

// FastAPI renvoie { detail: "..." } ou { detail: [{ msg, loc }] } pour les erreurs de validation.
function messageErreur(data, status) {
  const detail = data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail.map((d) => d.msg).join(' ');
  return MESSAGES[status] || 'Le serveur a rencontré un problème. Réessayez plus tard.';
}

// --- Tolérance au contrat ------------------------------------------------
// Le backend réel est la référence ; ces aides acceptent en plus les variantes déjà rencontrées
// (réponse enveloppée, rôle en minuscules, jeton seul, relevé avec ou sans jointures).

/** Déballe une liste : tableau direct ou objet `{ items | data | results }`. */
export function liste(donnees) {
  if (Array.isArray(donnees)) return donnees;
  for (const cle of ['items', 'data', 'results', 'resultats']) {
    if (Array.isArray(donnees?.[cle])) return donnees[cle];
  }
  return [];
}

/** `ADMIN` / `CONTRIBUTOR` quel que soit l'habillage renvoyé par le backend. */
export function normaliserRole(role) {
  const valeur = String(role ?? '').trim().toUpperCase();
  if (!valeur) return null;
  if (['ADMIN', 'ADMINISTRATEUR', 'ADMINISTRATOR', 'SUPERADMIN', 'SUPER_ADMIN'].includes(valeur)) return 'ADMIN';
  return 'CONTRIBUTOR';
}

/** Infos minimales d'un JWT quand le backend ne renvoie pas d'objet `user` (cas du backend réel). */
function utilisateurDuJeton(jeton) {
  try {
    const charge = JSON.parse(atob(String(jeton).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return {
      id: charge.sub ?? charge.id ?? charge.user_id ?? null,
      username: charge.username ?? charge.preferred_username ?? charge.email ?? null,
      role: charge.role ?? charge.roles?.[0] ?? charge.scope ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Réponse de connexion normalisée : jeton + `user.role` garantis.
 * `identifiant` (ce que l'utilisateur a saisi) sert de nom affiché quand le JWT ne contient
 * qu'un identifiant technique — c'est le cas du backend réel.
 */
export function normaliserSession(donnees, identifiant = null) {
  const jeton = donnees?.access_token ?? donnees?.accessToken ?? donnees?.token ?? donnees?.jwt ?? null;
  const brut = donnees?.user ?? donnees?.utilisateur ?? (jeton ? utilisateurDuJeton(jeton) : null) ?? {};
  const username = identifiant ?? brut.username ?? brut.email ?? brut.login ?? null;
  const role = normaliserRole(brut.role ?? brut.role_name);
  const user = username || role ? { ...brut, id: brut.id ?? null, username: username ?? '—', role } : null;
  return { ...donnees, access_token: jeton, token_type: donnees?.token_type ?? 'bearer', user };
}

async function request(method, path, { query, body } = {}) {
  const url = new URL(BASE + path, location.origin);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  }
  const headers = { Accept: 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body instanceof FormData) payload = body; // le navigateur pose lui-même le Content-Type multipart
  else if (body instanceof URLSearchParams) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, 'Serveur injoignable. Vérifiez votre connexion puis réessayez.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, messageErreur(data, res.status), data);
  return data;
}

export const getCategories = async () => liste(await request('GET', '/categories'));
export const getMarkets = async () => liste(await request('GET', '/markets'));

/** Nom d'un champ qui peut être une chaîne (nom joint) ou un objet `{ name }`. */
const nomDe = (valeur) => (typeof valeur === 'string' ? valeur : valeur?.name ?? null);
const nombre = (valeur) => {
  const n = Number(valeur);
  return Number.isFinite(n) ? n : valeur;
};

/**
 * Normalise les relevés : le backend réel renvoie `product` / `market` / `area` / `unit` / `reliability`.
 * Si un déploiement plus ancien ne joint rien, les noms sont complétés depuis `/products` et `/markets`
 * (une seule paire d'appels, et seulement si nécessaire).
 */
async function completerReleves(releves) {
  const bruts = liste(releves).map((r) => ({
    ...r,
    price: nombre(r.price),
    status: r.status ?? 'APPROVED',
    product_name: r.product_name ?? nomDe(r.product),
    market_name: r.market_name ?? nomDe(r.market),
    market_area: r.market_area ?? r.area ?? r.zone ?? null,
    reliability_labels: r.reliability_labels ?? [],
  }));
  const manque = bruts.some((r) => !r.product_name || !r.market_name || r.unit === undefined || r.market_area == null);
  if (!bruts.length || !manque) return bruts;

  const [produits, marches] = await Promise.all([request('GET', '/products'), request('GET', '/markets')]);
  const parProduit = new Map(liste(produits).map((p) => [p.id, p]));
  const parMarche = new Map(liste(marches).map((m) => [m.id, m]));

  return bruts.map((r) => {
    const p = parProduit.get(r.product_id) ?? {};
    const m = parMarche.get(r.market_id) ?? {};
    return {
      ...r,
      product_name: r.product_name ?? p.name ?? '—',
      unit: r.unit ?? p.unit ?? '',
      market_name: r.market_name ?? m.name ?? '—',
      market_area: r.market_area ?? m.area ?? m.zone ?? '',
    };
  });
}

const normaliserAlertes = (alertes) =>
  liste(alertes)
    .map((a) => (typeof a === 'string' ? a : a?.message ?? a?.msg ?? a?.label ?? ''))
    .filter(Boolean);

// `limit=500` (maximum du backend) : les agrégats du catalogue et les compteurs par marché
// ne doivent pas être tronqués par la pagination par défaut (100).
export const getPrices = async ({ product_id, market_id } = {}) =>
  completerReleves(await request('GET', '/prices', { query: { product_id, market_id, limit: 500 } }));

const aDesAgregats = (p) =>
  Boolean(p) && p.category_name !== undefined && p.markets_count !== undefined && p.approved_count !== undefined;

/**
 * Complète la table `products` avec les agrégats attendus par les vues :
 * nom de catégorie, nombre de marchés distincts, nombre de relevés approuvés et plus bas relevé.
 * Un champ déjà fourni par le backend est conservé tel quel.
 */
export function enrichirProduits(produits, categories, releves) {
  const nomCategorie = new Map(categories.map((c) => [c.id, c.name]));
  const approuvesParProduit = new Map();
  for (const r of releves) {
    if (r.status && r.status !== 'APPROVED') continue;
    const listeProduit = approuvesParProduit.get(r.product_id) ?? [];
    listeProduit.push(r);
    approuvesParProduit.set(r.product_id, listeProduit);
  }

  return produits.map((p) => {
    const obs = approuvesParProduit.get(p.id) ?? [];
    const plusBas = obs.reduce((min, r) => (!min || r.price < min.price ? r : min), null);
    return {
      ...p,
      category_name: p.category_name ?? nomCategorie.get(p.category_id) ?? '—',
      markets_count: p.markets_count ?? new Set(obs.map((r) => r.market_id)).size,
      approved_count: p.approved_count ?? obs.length,
      lowest_observation:
        p.lowest_observation !== undefined
          ? p.lowest_observation
          : plusBas
            ? { price: plusBas.price, observed_at: plusBas.observed_at, market_name: plusBas.market_name }
            : null,
    };
  });
}

async function completerProduits(produits) {
  if (!produits.length || produits.every(aDesAgregats)) return produits;
  const [categories, releves] = await Promise.all([getCategories(), getPrices()]);
  return enrichirProduits(produits, categories, releves);
}

export async function getProducts({ category_id, q } = {}) {
  const produits = liste(await request('GET', '/products', { query: { category_id, q } }));
  return completerProduits(produits);
}

export async function comparePrices(productId) {
  const donnees = await request('GET', `/prices/compare/${encodeURIComponent(productId)}`);
  const observations = await completerReleves(donnees?.observations);
  const produit = { ...(donnees?.product ?? {}) };
  // Le backend réel renvoie { id, name, unit } : la catégorie se lit dans /products.
  if (produit.category_id === undefined) {
    const connu = liste(await request('GET', '/products')).find((p) => p.id === produit.id);
    if (connu) Object.assign(produit, { category_id: connu.category_id, unit: produit.unit ?? connu.unit });
  }
  // Le plus bas relevé du backend est brut (sans `market_name` / `market_area`) : on prend la version
  // normalisée de la même observation, sinon la première (tri par prix croissant).
  const brutPlusBas = donnees?.lowest_observation ?? null;
  const plusBas = (brutPlusBas && observations.find((o) => o.id === brutPlusBas.id)) ?? observations[0] ?? brutPlusBas;

  if (aDesAgregats(produit)) {
    return { ...donnees, product: produit, observations, lowest_observation: plusBas };
  }
  const categories = await getCategories();
  const [complete] = enrichirProduits([produit], categories, observations);
  return { ...donnees, product: complete, observations, lowest_observation: plusBas };
}

/** Recherche insensible aux accents et à la casse (même règle que le backend). */
const normaliser = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .trim();

/**
 * Recherche : `/products?q=&category_id=` (le backend filtre sur le nom), puis agrégats.
 * La réponse est une liste de produits, comme le catalogue.
 */
export async function searchPrices({ q, category_id } = {}) {
  const terme = String(q ?? '').trim();
  if (!terme) throw new ApiError(422, 'Saisissez au moins un caractère.');
  const produits = liste(await request('GET', '/products', { query: { q: terme, category_id } }));
  const cherche = normaliser(terme);
  // Ceinture et bretelles : si un backend ignore `q`, on filtre ici (accents et casse ignorés).
  return completerProduits(produits.filter((p) => normaliser(p.name).includes(cherche)));
}

/**
 * Création de compte : `POST /api/auth/register` `{ username, email, password }` → `201` avec
 * l'utilisateur (`{ id, username, email, role, created_at }`, toujours `CONTRIBUTOR`).
 * `409` si l'identifiant ou l'email est déjà pris. Ne renvoie pas de jeton : on se connecte ensuite.
 */
export function inscrire({ username, email, password }) {
  return request('POST', '/auth/register', { body: { username, email, password } });
}

/**
 * Connexion. Le backend réel attend `{ username_or_email, password }` ; le démonstrateur `{ username }`.
 * On envoie les deux clés (Pydantic ignore les champs inconnus). Si le backend n'accepte que le
 * formulaire OAuth2 (422/415 sur du JSON), on rejoue en `x-www-form-urlencoded`. Un 401 n'est jamais rejoué.
 */
export async function login({ username, password }) {
  const corps = { username_or_email: username, username, password };
  try {
    return normaliserSession(await request('POST', '/auth/login', { body: corps }), username);
  } catch (err) {
    if (err?.status !== 415 && err?.status !== 422) throw err;
    try {
      return normaliserSession(
        await request('POST', '/auth/login', { body: new URLSearchParams(corps) }),
        username,
      );
    } catch {
      throw err;
    }
  }
}

/**
 * Contribution : le backend réel attend du JSON
 * `{ product_id, market_id, price, observed_at, source_note }` (pas de multipart, pas de photo).
 * Un `FormData` est converti et sa pièce jointe éventuelle est ignorée.
 */
export function submitPrice(champs) {
  if (champs instanceof FormData) {
    const objet = {};
    for (const [cle, valeur] of champs.entries()) {
      if (typeof valeur === 'string' && cle !== 'photo') objet[cle] = valeur;
    }
    return request('POST', '/prices', {
      body: {
        ...objet,
        product_id: nombre(objet.product_id),
        market_id: nombre(objet.market_id),
        price: nombre(objet.price),
      },
    });
  }
  return request('POST', '/prices', { body: champs });
}

export const getMyPrices = async () => completerReleves(await request('GET', '/me/prices'));

export async function getPendingPrices() {
  const releves = await completerReleves(await request('GET', '/admin/prices/pending'));
  return releves.map((r) => ({ ...r, alerts: normaliserAlertes(r.alerts) }));
}

export const approvePrice = (id) => request('POST', `/admin/prices/${encodeURIComponent(id)}/approve`);
export const rejectPrice = (id, reason) =>
  request('POST', `/admin/prices/${encodeURIComponent(id)}/reject`, { body: { reason } });
