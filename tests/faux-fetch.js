// Faux `fetch` branché sur le serveur simulé : les tests exercent le vrai client src/api/http.js
// (méthode, chemin, jeton, multipart) au lieu d'un client de test séparé.
import { creerBackend } from '../tools/serveur-simule.js';

export function installerFauxBackend(options = {}) {
  const backend = creerBackend(options);

  globalThis.fetch = async (url, init = {}) => {
    const cible = new URL(String(url), 'http://localhost');
    const entetes = init.headers ?? {};
    const autorisation = String(entetes.Authorization ?? entetes.authorization ?? '');
    const token = autorisation.startsWith('Bearer ') ? autorisation.slice(7) : null;

    let corps;
    if (init.body instanceof FormData) corps = init.body;
    else if (typeof init.body === 'string') corps = JSON.parse(init.body);

    const reponse = backend.traiter({
      method: init.method ?? 'GET',
      path: cible.pathname.replace(/^\/api/, ''),
      search: cible.searchParams,
      token,
      corps,
    });

    return new Response(reponse.status === 204 ? null : JSON.stringify(reponse.body), {
      status: reponse.status,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return backend;
}
