// Client réel : fetch vers l'API FastAPI, URL de base relative (/api) servie par nginx ou le proxy Vite.
// Le contrat est décrit dans docs/API.md. Le backend ne fournit que les tables brutes : les agrégats
// du catalogue (nom de catégorie, nombre de marchés, plus bas relevé) sont calculés ici.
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

// --- Tolérance au contrat du backend -------------------------------------
// Le backend peut répondre en tableau direct ou en objet enveloppé, renvoyer des relevés
// bruts (jointures absentes), un rôle en minuscules ou seulement un jeton.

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

/** Infos minimales d'un JWT quand le backend ne renvoie pas d'objet `user`. */
function utilisateurDuJeton(jeton) {
  try {
    const charge = JSON.parse(atob(String(jeton).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return {
      id: charge.sub ?? charge.id ?? charge.user_id ?? null,
      username: charge.username ?? charge.preferred_username ?? charge.sub ?? charge.email ?? null,
      role: charge.role ?? charge.roles?.[0] ?? charge.scope ?? null,
    };
  } catch {
    return null;
  }
}

/** Réponse de connexion normalisée : `access_token` + `user.role` garantis si le backend les donne. */
export function normaliserSession(donnees) {
  const jeton = donnees?.access_token ?? donnees?.accessToken ?? donnees?.token ?? donnees?.jwt ?? null;
  const brut = donnees?.user ?? donnees?.utilisateur ?? (jeton ? utilisateurDuJeton(jeton) : null);
  const user = brut
    ? {
        ...brut,
        id: brut.id ?? null,
        username: brut.username ?? brut.email ?? brut.login ?? '—',
        role: normaliserRole(brut.role ?? brut.role_name),
      }
    : null;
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

/**
 * Complète les relevés bruts : si le backend ne joint pas `product_name`, `market_name`,
 * `unit` et `market_area`, ils sont déduits de `/products` et `/markets` (une seule paire d'appels).
 */
async function completerReleves(releves) {
  const bruts = liste(releves).map((r) => ({ ...r, price: Number(r.price), status: r.status ?? 'APPROVED' }));
  const manque = bruts.some((r) => !r.product_name || !r.market_name || r.unit === undefined || r.market_area === undefined);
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
      market_area: r.market_area ?? m.area ?? '',
    };
  });
}

const normaliserAlertes = (alertes) =>
  liste(alertes)
    .map((a) => (typeof a === 'string' ? a : a?.message ?? a?.msg ?? a?.label ?? ''))
    .filter(Boolean);

export const getPrices = async ({ product_id, market_id } = {}) =>
  completerReleves(await request('GET', '/prices', { query: { product_id, market_id } }));

/** Recherche insensible aux accents et à la casse (repli local si la route n'existe pas). */
export const normaliserRecherche = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .trim();

const aDesAgregats = (p) =>
  Boolean(p) && p.category_name !== undefined && p.markets_count !== undefined && p.approved_count !== undefined;

/**
 * Complète la table `products` avec les agrégats attendus par les vues (F1) :
 * nom de catégorie, nombre de marchés distincts, nombre de relevés approuvés et plus bas relevé.
 * Un champ déjà fourni par le backend est conservé tel quel.
 */
export function enrichirProduits(produits, categories, releves) {
  const nomCategorie = new Map(categories.map((c) => [c.id, c.name]));
  const approuvesParProduit = new Map();
  for (const r of releves) {
    if (r.status && r.status !== 'APPROVED') continue;
    const liste = approuvesParProduit.get(r.product_id) ?? [];
    liste.push(r);
    approuvesParProduit.set(r.product_id, liste);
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

export async function getProducts({ category_id } = {}) {
  const produits = liste(await request('GET', '/products', { query: { category_id } }));
  return completerProduits(produits);
}

export async function comparePrices(productId) {
  const donnees = await request('GET', `/prices/compare/${encodeURIComponent(productId)}`);
  const observations = await completerReleves(donnees?.observations);
  const plusBas = donnees?.lowest_observation ?? observations[0] ?? null;
  if (aDesAgregats(donnees?.product)) return { ...donnees, observations, lowest_observation: plusBas };
  // Le backend renvoie la table `products` brute : on complète le produit comme au catalogue.
  const categories = await getCategories();
  const [produit] = enrichirProduits([donnees.product], categories, observations);
  return { ...donnees, product: produit, observations, lowest_observation: plusBas };
}

export async function searchPrices({ q, category_id } = {}) {
  try {
    return await completerProduits(liste(await request('GET', '/prices/search', { query: { q, category_id } })));
  } catch (err) {
    // Route absente du backend (déploiement plus ancien) : on filtre le catalogue côté client.
    if (err?.status !== 404) throw err;
    const terme = normaliserRecherche(q);
    const produits = await getProducts({ category_id });
    return produits.filter((p) => normaliserRecherche(p.name).includes(terme));
  }
}

/**
 * Connexion. Le contrat envoie du JSON ; si le backend n'accepte que le formulaire OAuth2
 * (`OAuth2PasswordRequestForm` de FastAPI répond 422/415 sur du JSON), on rejoue le même
 * identifiant en `x-www-form-urlencoded`. Le message d'origine est conservé si les deux échouent.
 */
export async function login({ username, password }) {
  try {
    return normaliserSession(await request('POST', '/auth/login', { body: { username, password } }));
  } catch (err) {
    if (err?.status !== 415 && err?.status !== 422) throw err;
    try {
      return normaliserSession(await request('POST', '/auth/login', { body: new URLSearchParams({ username, password }) }));
    } catch {
      throw err;
    }
  }
}
export const submitPrice = (formData) => request('POST', '/prices', { body: formData });
export const getMyPrices = async () => completerReleves(await request('GET', '/me/prices'));

export async function getPendingPrices() {
  const releves = await completerReleves(await request('GET', '/admin/prices/pending'));
  return releves.map((r) => ({ ...r, alerts: normaliserAlertes(r.alerts) }));
}
export const approvePrice = (id) => request('POST', `/admin/prices/${encodeURIComponent(id)}/approve`);
export const rejectPrice = (id, reason) =>
  request('POST', `/admin/prices/${encodeURIComponent(id)}/reject`, { body: { reason } });
