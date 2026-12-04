import { describe, it, expect, beforeEach } from 'vitest';
import * as http from '../src/api/http.js';
import { METHODES } from '../src/api/interface.js';
import { setSession, clearSession } from '../src/api/session.js';
import { installerFauxBackend } from './faux-fetch.js';

const seConnecter = async (username) => {
  const r = await http.login({ username, password: 'demo1234' });
  setSession({ token: r.access_token, user: r.user });
  return r;
};

beforeEach(() => {
  installerFauxBackend();
  clearSession();
});

describe('client HTTP', () => {
  it('expose toutes les méthodes de l’interface', () => {
    for (const nom of METHODES) expect(typeof http[nom], `http.${nom}`).toBe('function');
  });

  it('traduit une panne serveur en ApiError lisible', async () => {
    installerFauxBackend({ pannes: { '/categories': 500 } });
    await expect(http.getCategories()).rejects.toMatchObject({ status: 500 });
    await expect(http.getCategories()).rejects.not.toThrow(/undefined/);
  });
});

describe('création de compte', () => {
  it('crée un compte réel puis ouvre la session avec le même mot de passe', async () => {
    const cree = await http.inscrire({ username: 'awa.diallo', email: 'Awa.Diallo@Example.com', password: 'motdepasse1' });
    expect(cree).toMatchObject({ username: 'awa.diallo', role: 'CONTRIBUTOR' });

    const r = await http.login({ username: 'awa.diallo', password: 'motdepasse1' });
    expect(r.user).toMatchObject({ username: 'awa.diallo', role: 'CONTRIBUTOR' });
  });

  it('refuse un identifiant ou un email déjà utilisé', async () => {
    await http.inscrire({ username: 'awa.diallo', email: 'awa@example.com', password: 'motdepasse1' });
    await expect(http.inscrire({ username: 'awa.diallo', email: 'autre@example.com', password: 'motdepasse1' })).rejects.toMatchObject({ status: 409 });
    await expect(http.inscrire({ username: 'awa2', email: 'awa@example.com', password: 'motdepasse1' })).rejects.toMatchObject({ status: 409 });
  });

  it('refuse les valeurs que le backend rejette (mot de passe court, email invalide)', async () => {
    await expect(http.inscrire({ username: 'k', email: 'x@y.z', password: 'court' })).rejects.toMatchObject({ status: 422 });
    await expect(http.inscrire({ username: 'kadi', email: 'sans-arobase', password: 'motdepasse1' })).rejects.toMatchObject({ status: 422 });
  });
});

describe('connexion', () => {
  it('envoie exactement les identifiants saisis : aucun compte en dur dans le front', async () => {
    let recu = null;
    globalThis.fetch = async (_url, init = {}) => {
      recu = JSON.parse(init.body);
      return new Response(
        JSON.stringify({ access_token: 'jwt', token_type: 'bearer', user: { id: 3, username: recu.username, role: 'CONTRIBUTOR' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const r = await http.login({ username: 'jordie', password: 'monmotdepasse' });
    // `username_or_email` est ce qu'attend le backend réel ; `username` couvre le démonstrateur.
    expect(recu).toEqual({ username_or_email: 'jordie', username: 'jordie', password: 'monmotdepasse' });
    expect(r.user.username).toBe('jordie');
  });

  it('rejette un compte inconnu avec le message du backend', async () => {
    await expect(http.login({ username: 'inconnu', password: 'x' })).rejects.toMatchObject({ status: 401 });
  });

  it('rejoue en formulaire OAuth2 quand le backend refuse le JSON', async () => {
    const vus = [];
    globalThis.fetch = async (_url, init = {}) => {
      const type = String(init.headers?.['Content-Type'] ?? 'aucun');
      vus.push(type);
      if (type !== 'application/x-www-form-urlencoded') {
        return new Response(JSON.stringify({ detail: [{ msg: 'field required', loc: ['body', 'username'] }] }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      expect(String(init.body)).toContain('username=jordie');
      return new Response(
        JSON.stringify({ access_token: 'jwt', token_type: 'bearer', user: { id: 7, username: 'jordie', role: 'ADMIN' } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const r = await http.login({ username: 'jordie', password: 'secret' });
    expect(r).toMatchObject({ access_token: 'jwt', user: { username: 'jordie', role: 'ADMIN' } });
    expect(vus).toEqual(['application/json', 'application/x-www-form-urlencoded']);
  });

  it('ne rejoue pas un identifiant refusé (401)', async () => {
    let appels = 0;
    globalThis.fetch = async () => {
      appels += 1;
      return new Response(JSON.stringify({ detail: 'Identifiants invalides' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    await expect(http.login({ username: 'jordie', password: 'faux' })).rejects.toMatchObject({ status: 401 });
    expect(appels).toBe(1);
  });
});

/** Faux fetch qui ne sert que les routes déclarées (404 sinon) : simule un autre contrat. */
const repondre = (routes) => {
  globalThis.fetch = async (url) => {
    const chemin = new URL(String(url), 'http://localhost').pathname;
    const corps = routes[chemin];
    if (corps === undefined) {
      return new Response(JSON.stringify({ detail: 'absent' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify(corps), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
};

describe('tolérance au contrat réel du backend', () => {
  it('complète les relevés bruts qui n’ont pas de jointures', async () => {
    repondre({
      '/api/prices': [{ id: 1, product_id: 1, market_id: 4, price: '575', observed_at: '2026-11-30T10:00:00Z' }],
      '/api/products': [{ id: 1, name: 'Riz brisé parfumé', unit: 'kg' }],
      '/api/markets': [{ id: 4, name: 'Marché Thiaroye', area: 'Pikine' }],
    });

    const [releve] = await http.getPrices();
    expect(releve).toMatchObject({
      product_name: 'Riz brisé parfumé',
      unit: 'kg',
      market_name: 'Marché Thiaroye',
      market_area: 'Pikine',
      price: 575,
      status: 'APPROVED',
    });
  });

  it('déballe une réponse enveloppée { items }', async () => {
    repondre({ '/api/categories': { items: [{ id: 1, name: 'Céréales' }] }, '/api/markets': { results: [] } });
    expect(await http.getCategories()).toEqual([{ id: 1, name: 'Céréales' }]);
    expect(await http.getMarkets()).toEqual([]);
  });

  it('lit le rôle en minuscules et accepte `token` au lieu de `access_token`', async () => {
    repondre({ '/api/auth/login': { token: 'abc', user: { id: 2, username: 'jordie', role: 'administrateur' } } });
    const r = await http.login({ username: 'jordie', password: 'secret' });
    expect(r.access_token).toBe('abc');
    expect(r.user).toMatchObject({ username: 'jordie', role: 'ADMIN' });
  });

  it('déduit l’utilisateur du JWT quand le backend ne renvoie que le jeton', async () => {
    const charge = btoa(JSON.stringify({ sub: 'contributeur.demo', role: 'contributor' })).replace(/=+$/, '');
    const jeton = `entete.${charge}.signature`;
    repondre({ '/api/auth/login': { access_token: jeton } });

    const r = await http.login({ username: 'contributeur.demo', password: 'secret' });
    expect(r.user).toMatchObject({ username: 'contributeur.demo', role: 'CONTRIBUTOR' });
  });

  it('normalise les alertes objets de la file de modération', async () => {
    repondre({
      '/api/admin/prices/pending': [
        { id: 9, product_id: 1, market_id: 4, price: 900, status: 'PENDING', product_name: 'A', unit: 'kg', market_name: 'B', market_area: 'C', alerts: ['écart', { message: 'photo absente' }] },
      ],
    });
    const [releve] = await http.getPendingPrices();
    expect(releve.alerts).toEqual(['écart', 'photo absente']);
  });
});

describe('agrégats du catalogue calculés côté client (F1)', () => {
  it('complète la table products brute avec catégorie, compteurs et plus bas relevé', async () => {
    const produits = await http.getProducts();
    expect(produits).toHaveLength(12);
    const riz = produits.find((p) => p.id === 1);
    expect(riz).toMatchObject({
      name: 'Riz brisé parfumé',
      category_id: 1,
      category_name: 'Céréales',
      unit: 'kg',
      markets_count: 4,
      approved_count: 4,
    });
    expect(riz.lowest_observation).toEqual({
      price: 575,
      observed_at: expect.any(String),
      market_name: 'Marché Thiaroye',
    });
  });

  it('donne un plus bas relevé nul à un produit jamais approuvé', async () => {
    const oeuf = (await http.getProducts()).find((p) => p.id === 12);
    expect(oeuf).toMatchObject({ approved_count: 0, markets_count: 0, lowest_observation: null });
  });

  it('conserve les agrégats déjà fournis par le backend sans appel supplémentaire', async () => {
    const produits = http.enrichirProduits(
      [{ id: 1, name: 'X', category_id: 1, unit: 'kg', category_name: 'Déjà', markets_count: 9, approved_count: 9, lowest_observation: null }],
      [{ id: 1, name: 'Céréales' }],
      [],
    );
    expect(produits[0]).toMatchObject({ category_name: 'Déjà', markets_count: 9, approved_count: 9 });
  });

  it('filtre le catalogue par catégorie', async () => {
    const legumes = await http.getProducts({ category_id: 4 });
    expect(legumes).toHaveLength(3);
    expect(legumes.every((p) => p.category_id === 4)).toBe(true);
  });
});

describe('vues publiques', () => {
  it('GET /prices ne renvoie que des relevés APPROVED', async () => {
    const prix = await http.getPrices();
    expect(prix.length).toBe(26);
    expect(prix.every((r) => r.status === 'APPROVED')).toBe(true);
  });

  it('la comparaison est triée par prix croissant avec le plus bas relevé', async () => {
    const c = await http.comparePrices(1);
    expect(c.product.id).toBe(1);
    expect(c.product.category_name).toBe('Céréales');
    expect(c.product.approved_count).toBe(4);
    const prix = c.observations.map((o) => o.price);
    expect(prix).toEqual([...prix].sort((a, b) => a - b));
    expect(c.lowest_observation.price).toBe(Math.min(...prix));
    expect(c.observations.every((o) => o.status === 'APPROVED')).toBe(true);
    expect(c.observations[0]).toMatchObject({
      market_name: expect.any(String),
      unit: 'kg',
      observed_at: expect.any(String),
      source_note: expect.any(String),
      reliability_labels: expect.any(Array),
    });
  });

  it('un produit sans relevé approuvé donne une comparaison vide', async () => {
    const c = await http.comparePrices(12);
    expect(c.observations).toEqual([]);
    expect(c.lowest_observation).toBeNull();
  });

  it('un produit inconnu donne 404', async () => {
    await expect(http.comparePrices(999)).rejects.toMatchObject({ status: 404 });
  });

  it('la recherche ignore accents et casse, et refuse une requête vide', async () => {
    const r = await http.searchPrices({ q: 'HUILE' });
    expect(r.map((p) => p.id).sort()).toEqual([4, 5]);
    expect(r[0].category_name).toBe('Huiles');
    expect((await http.searchPrices({ q: 'oeuf' })).map((p) => p.id)).toEqual([12]);
    expect(await http.searchPrices({ q: 'sucre', category_id: 1 })).toEqual([]);
    await expect(http.searchPrices({ q: '  ' })).rejects.toMatchObject({ status: 422 });
  });

  it('recherche côté serveur (q) et renvoie des produits complets', async () => {
    const r = await http.searchPrices({ q: 'oeuf' });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 12, name: 'Œuf', category_name: 'Épicerie', approved_count: expect.any(Number) });
  });
});

describe('authentification et rôles', () => {
  it('refuse un mauvais mot de passe', async () => {
    await expect(http.login({ username: 'admin.demo', password: 'faux' })).rejects.toMatchObject({ status: 401 });
  });

  it('renvoie un jeton et le rôle', async () => {
    const r = await seConnecter('contributeur.demo');
    expect(r).toMatchObject({ access_token: expect.any(String), token_type: 'bearer', user: { role: 'CONTRIBUTOR' } });
    expect(r.user).not.toHaveProperty('password');
  });

  it('bloque un anonyme (401) et un mauvais rôle (403)', async () => {
    await expect(http.getMyPrices()).rejects.toMatchObject({ status: 401 });
    await seConnecter('contributeur.demo');
    await expect(http.getPendingPrices()).rejects.toMatchObject({ status: 403 });
  });
});

describe('contribution puis modération', () => {
  const releve = {
    product_id: 3,
    market_id: 3,
    price: 410,
    observed_at: new Date(Date.now() - 3_600_000).toISOString(),
    source_note: 'Test',
  };

  it('envoie un JSON, garde le relevé PENDING invisible, puis l’admin l’approuve', async () => {
    await seConnecter('contributeur.demo');
    const r = await http.submitPrice(releve);
    expect(r).toMatchObject({ id: expect.any(Number), status: 'PENDING' });
    expect((await http.getPrices()).some((p) => p.id === r.id)).toBe(false);
    expect((await http.getMyPrices()).find((p) => p.id === r.id).status).toBe('PENDING');
    await expect(http.submitPrice(releve)).rejects.toMatchObject({ status: 409 });

    await seConnecter('admin.demo');
    const file = await http.getPendingPrices();
    expect(file.every((p) => p.status === 'PENDING' && Array.isArray(p.alerts))).toBe(true);
    expect(file.some((p) => p.contributor_username)).toBe(true);
    await http.approvePrice(r.id);
    expect((await http.getPrices()).some((p) => p.id === r.id)).toBe(true);
    await expect(http.approvePrice(r.id)).rejects.toMatchObject({ status: 409 });
  });

  it('refuse un refus sans motif et passe le relevé en REJECTED', async () => {
    await seConnecter('admin.demo');
    const [premier] = await http.getPendingPrices();
    await expect(http.rejectPrice(premier.id, ' ')).rejects.toMatchObject({ status: 422 });
    await http.rejectPrice(premier.id, 'Prix incohérent');
    await seConnecter('contributeur.demo');
    expect((await http.getMyPrices()).find((p) => p.id === premier.id).status).toBe('REJECTED');
  });

  it('refuse un prix négatif côté serveur aussi', async () => {
    await seConnecter('contributeur.demo');
    await expect(http.submitPrice({ ...releve, price: -1 })).rejects.toMatchObject({ status: 422 });
  });
});
