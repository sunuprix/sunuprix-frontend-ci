// Rendu de la page d'accueil sur le client réel : chiffres, aperçu, et état d'erreur.
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';

let accueil;
let installerFauxBackend;

beforeAll(async () => {
  accueil = await import('../src/pages/accueil.js');
  ({ installerFauxBackend } = await import('./faux-fetch.js'));
});
beforeEach(() => installerFauxBackend());
afterEach(() => {
  delete globalThis.fetch;
});

const attendreRendu = () => new Promise((r) => setTimeout(r, 0));

describe('page d’accueil', () => {
  it('affiche les chiffres et le plus bas relevé par produit', async () => {
    const el = document.createElement('div');
    document.body.append(el);
    await accueil.render(el);
    await attendreRendu();

    const chiffres = [...el.querySelectorAll('.stats dd')].map((dd) => dd.textContent);
    expect(chiffres.slice(0, 3)).toEqual(['12', '5', '26']);
    const lignes = el.querySelectorAll('[data-zone="apercu"] tbody tr');
    expect(lignes.length).toBe(6);
    expect(lignes[0].querySelector('a').getAttribute('href')).toMatch(/^#\/comparer\/\d+$/);
    // « Derniers prix publiés » : tri par date d'observation décroissante, pas par nombre de relevés.
    expect(lignes[0].textContent).toContain('Poisson yaboye');
    // Étiquettes de la une : les 5 relevés les plus récents de l'API, liés à la comparaison.
    const etiquettes = el.querySelectorAll('.etiquette a');
    expect(etiquettes.length).toBe(5);
    expect(etiquettes[0].textContent).toContain('Poisson yaboye');
    expect(etiquettes[0].getAttribute('href')).toBe(lignes[0].querySelector('a').getAttribute('href'));
    expect(el.textContent).toContain('non garanti actuel');
    expect(el.textContent).not.toMatch(/prix garanti|officiel/i);
    el.remove();
  });

  it('affiche l’état d’erreur si l’API est injoignable', async () => {
    globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    const el = document.createElement('div');
    document.body.append(el);
    await accueil.render(el);
    await attendreRendu();
    expect(el.querySelector('[data-zone="apercu"] [role="alert"]').textContent).toContain('Serveur injoignable.');
    expect(el.querySelector('.stats dd').textContent).toBe('—');
    el.remove();
  });
});
