// Parcours complets sur le client réel, branché sur le serveur simulé via un faux `fetch`.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

let http;
let session;
let catalogue;
let categories;
let marches;
let recherche;
let comparaison;
let login;
let inscription;
let contribuer;
let suivis;
let admin;
let installerFauxBackend;

beforeAll(async () => {
  [http, session, { installerFauxBackend }, catalogue, categories, marches, recherche, comparaison, login, inscription, contribuer, suivis, admin] =
    await Promise.all([
      import('../src/api/http.js'),
      import('../src/api/session.js'),
      import('./faux-fetch.js'),
      import('../src/pages/catalogue.js'),
      import('../src/pages/categories.js'),
      import('../src/pages/marches.js'),
      import('../src/pages/recherche.js'),
      import('../src/pages/comparaison.js'),
      import('../src/pages/login.js'),
      import('../src/pages/inscription.js'),
      import('../src/pages/contribuer.js'),
      import('../src/pages/mes-contributions.js'),
      import('../src/pages/admin.js'),
    ]);
});

beforeEach(() => {
  installerFauxBackend();
  session.clearSession();
  document.body.innerHTML = '';
});

const attendre = async () => {
  for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0));
};

const monter = () => {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
};

const connecter = async (username) => {
  const r = await http.login({ username, password: 'demo1234' });
  session.setSession({ token: r.access_token, user: r.user });
};

const soumettre = (form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

describe('catalogue', () => {
  it('liste les produits et filtre par catégorie', async () => {
    const el = monter();
    await catalogue.render(el);
    await attendre();

    expect(el.querySelectorAll('[data-zone="produits"] tbody tr')).toHaveLength(12);
    expect(el.querySelectorAll('.tabs a')).toHaveLength(3);

    el.querySelector('.puce[data-id="4"]').click();
    await attendre();
    expect(el.querySelectorAll('[data-zone="produits"] tbody tr')).toHaveLength(3);
    expect(el.querySelector('.puce[data-id="4"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('présélectionne la catégorie passée dans l’URL', async () => {
    const el = monter();
    await catalogue.render(el, { query: new URLSearchParams('category_id=4') });
    await attendre();

    expect(el.querySelectorAll('[data-zone="produits"] tbody tr')).toHaveLength(3);
    expect(el.querySelector('.puce[data-id="4"]').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('catégories et marchés', () => {
  it('liste les catégories avec le nombre de produits et un lien filtrant', async () => {
    const el = monter();
    await categories.render(el);
    await attendre();

    expect(el.querySelectorAll('.categorie')).toHaveLength(6);
    expect(el.textContent).toContain('Légumes');
    expect(el.querySelector('.categorie[href="#/catalogue?category_id=4"]')).toBeTruthy();
    expect(el.textContent).toContain('3 produits');
  });

  it('liste les marchés avec leur zone et leurs relevés approuvés', async () => {
    const el = monter();
    await marches.render(el);
    await attendre();

    expect(el.querySelectorAll('[data-zone="marches"] tbody tr')).toHaveLength(5);
    expect(el.textContent).toContain('Marché Sandaga');
    expect(el.textContent).toContain('Dakar Plateau');
    expect(el.textContent).toContain('Relevés approuvés');
  });
});

describe('recherche', () => {
  it('affiche les produits correspondant à la requête de l’URL', async () => {
    const el = monter();
    await recherche.render(el, { query: new URLSearchParams('q=huile') });
    await attendre();

    const resultats = el.querySelectorAll('.produit');
    expect(resultats).toHaveLength(2);
    expect(el.textContent).toContain('2 produits trouvés');
    expect(resultats[0].getAttribute('href')).toMatch(/^#\/comparer\/\d+$/);
  });

  it('refuse une recherche vide sans quitter la page', async () => {
    const el = monter();
    await recherche.render(el, { query: new URLSearchParams('') });
    await attendre();

    soumettre(el.querySelector('form'));
    expect(el.querySelector('[data-erreur="q"]').textContent).toContain('au moins un caractère');
  });
});

describe('comparaison et localisation', () => {
  it('trie par prix croissant, marque le plus bas et filtre par zone', async () => {
    const el = monter();
    await comparaison.render(el, { params: { id: '1' } });
    await attendre();

    const lignes = el.querySelectorAll('.releve');
    expect(lignes).toHaveLength(4);
    expect(lignes[0].classList.contains('releve--bas')).toBe(true);
    expect(el.querySelectorAll('#zone option')).toHaveLength(5); // Toutes + 4 zones

    const zone = el.querySelector('#zone');
    zone.value = 'Pikine';
    zone.dispatchEvent(new Event('change'));
    expect(el.querySelectorAll('.releve')).toHaveLength(1);
    expect(el.textContent).toContain('Marché Thiaroye');
  });

  it('géolocalise puis trie par distance', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok) => ok({ coords: { latitude: 14.6708, longitude: -17.4381 } }), // Marché Sandaga
      },
    });

    const el = monter();
    await comparaison.render(el, { params: { id: '1' } });
    await attendre();

    el.querySelector('[data-action="geo"]').click();
    await attendre();

    expect(el.querySelector('#tri').value).toBe('distance');
    expect(el.querySelector('.releve .releve__titre').textContent).toContain('Sandaga');
    expect(el.querySelector('.releve .releve__titre').textContent).toContain('à 0 m');
  });

  it('affiche un message clair pour un produit inconnu', async () => {
    const el = monter();
    await comparaison.render(el, { params: { id: '999' } });
    await attendre();
    expect(el.querySelector('[role="alert"]').textContent).toContain('introuvable');
  });
});

describe('connexion', () => {
  it('refuse un mauvais mot de passe puis ouvre la session', async () => {
    const el = monter();
    await login.render(el);

    el.querySelector('#username').value = 'contributeur.demo';
    el.querySelector('#password').value = 'faux';
    soumettre(el.querySelector('form'));
    await attendre();
    expect(el.querySelector('[data-zone="erreur"]').textContent).toContain('incorrect');
    expect(session.getUser()).toBeNull();

    el.querySelector('#password').value = 'demo1234';
    soumettre(el.querySelector('form'));
    await attendre();
    expect(session.getUser()).toMatchObject({ username: 'contributeur.demo', role: 'CONTRIBUTOR' });
  });

  it('déconnecte depuis la page Connexion et prévient la navigation', async () => {
    await connecter('contributeur.demo');
    const evenements = vi.fn();
    window.addEventListener('sunuprix:session', evenements);

    const el = monter();
    await login.render(el);
    expect(el.querySelector('[data-action="deconnexion"]')).toBeTruthy();

    el.querySelector('[data-action="deconnexion"]').click();
    await attendre();

    expect(session.getUser()).toBeNull();
    expect(el.querySelector('form')).toBeTruthy();
    // main.js écoute cet événement pour rafraîchir l'en-tête (compte affiché, liens de rôle).
    expect(evenements).toHaveBeenCalled();

    window.removeEventListener('sunuprix:session', evenements);
  });
});

describe('inscription', () => {
  it('crée un compte depuis le formulaire et ouvre la session', async () => {
    const el = monter();
    await inscription.render(el);

    const form = el.querySelector('form');
    form.elements.username.value = 'awa.diallo';
    form.elements.email.value = 'awa.diallo@example.com';
    form.elements.password.value = 'motdepasse1';
    form.elements.confirmation.value = 'motdepasse1';
    soumettre(form);
    await attendre();

    expect(session.getUser()).toMatchObject({ username: 'awa.diallo', role: 'CONTRIBUTOR' });
    // Le compte existe vraiment côté API : la connexion suivante fonctionne.
    const r = await http.login({ username: 'awa.diallo', password: 'motdepasse1' });
    expect(r.access_token).toBeTruthy();
  });

  it('valide les champs avant tout appel réseau', async () => {
    const el = monter();
    await inscription.render(el);

    const form = el.querySelector('form');
    form.elements.username.value = 'ab';
    form.elements.email.value = 'pas-un-email';
    form.elements.password.value = 'court';
    form.elements.confirmation.value = 'autre';
    soumettre(form);
    await attendre();

    expect(el.querySelector('[data-erreur="username"]').textContent).toContain('3 à 60');
    expect(el.querySelector('[data-erreur="email"]').textContent).toContain('invalide');
    expect(el.querySelector('[data-erreur="password"]').textContent).toContain('8 caractères');
    expect(el.querySelector('[data-erreur="confirmation"]').textContent).toContain('correspondent pas');
    expect(session.getUser()).toBeNull();
  });
});

describe('contribution et suivi', () => {
  it('envoie un relevé valide puis le retrouve en attente', async () => {
    await connecter('contributeur.demo');
    const el = monter();
    await contribuer.render(el);
    await attendre();

    const form = el.querySelector('form');
    form.elements.product_id.value = '3';
    form.elements.market_id.value = '3';
    form.elements.price.value = '410';
    form.elements.observed_at.value = new Date(Date.now() - 3_600_000).toISOString().slice(0, 16);
    form.elements.source_note.value = 'Observation directe';
    soumettre(form);
    await attendre();

    expect(el.textContent).toContain('en attente de validation');
    expect((await http.getMyPrices()).some((r) => r.product_id === 3 && r.price === 410)).toBe(true);

    const suivi = monter();
    await suivis.render(suivi);
    await attendre();
    const lignes = [...suivi.querySelectorAll('[data-zone="liste"] tbody tr')];
    expect(lignes.length).toBeGreaterThan(0);
    expect(lignes.some((tr) => tr.textContent.replace(/\s/g, '').includes('410FCFA'))).toBe(true);
  });

  it('affiche l’état vide d’avecEtats quand le contributeur n’a rien envoyé', async () => {
    await connecter('contributeur.demo');
    const { api } = await import('../src/api/interface.js');
    const espion = vi.spyOn(api, 'getMyPrices').mockResolvedValue([]);

    const el = monter();
    await suivis.render(el);
    await attendre();

    expect(el.querySelector('[data-zone="liste"]').textContent).toContain('pas encore proposé');
    expect(el.querySelectorAll('.compteur')).toHaveLength(0);
    espion.mockRestore();
  });

  it('signale les champs manquants sans appeler le serveur', async () => {
    await connecter('contributeur.demo');
    const el = monter();
    await contribuer.render(el);
    await attendre();

    const avant = (await http.getMyPrices()).length;
    const form = el.querySelector('form');
    soumettre(form);
    await attendre();
    expect(el.querySelector('[data-erreur="product_id"]').textContent).toBeTruthy();
    expect(el.querySelector('[data-erreur="price"]').textContent).toBeTruthy();
    expect(await http.getMyPrices()).toHaveLength(avant);
  });
});

describe('modération admin', () => {
  it('approuve un relevé puis refuse le suivant avec un motif', async () => {
    await connecter('admin.demo');
    const el = monter();
    await admin.render(el);
    await attendre();

    const avant = el.querySelectorAll('[data-releve]').length;
    expect(avant).toBeGreaterThan(1);

    el.querySelector('[data-action="approuver"]').click();
    await attendre();
    expect(el.querySelectorAll('[data-releve]')).toHaveLength(avant - 1);

    const boutonRefus = el.querySelector('[data-action="refuser"]');
    boutonRefus.click();
    const carte = boutonRefus.closest('[data-releve]');
    const formulaire = carte.querySelector('form[data-refus]');
    expect(formulaire.hidden).toBe(false);
    formulaire.elements.reason.value = 'Photo illisible';
    soumettre(formulaire);
    await attendre();

    expect(el.querySelectorAll('[data-releve]')).toHaveLength(avant - 2);
    expect(el.textContent).toContain('Relevé refusé');
  });
});
