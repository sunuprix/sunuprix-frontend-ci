// Serveur de démonstration : expose le contrat d'API (docs/API.md) en vrai HTTP, sans backend.
// Lancement : `npm run api:demo` (port 8000 par défaut, variable SUNUPRIX_API_PORT pour changer).
// Le serveur de dev Vite relaie déjà /api vers http://localhost:8000 : `npm run dev` suffit.
import { createServer } from 'node:http';
import { creerBackend } from './serveur-simule.js';

// On ignore un PORT=0 hérité de l'environnement (il ouvrirait un port aléatoire).
const PORT = Number(process.env.SUNUPRIX_API_PORT) || Number(process.env.PORT) || 8000;
const backend = creerBackend();

async function lireCorps(req) {
  const type = String(req.headers['content-type'] ?? '');
  if (type.includes('application/json')) {
    const morceaux = [];
    for await (const morceau of req) morceaux.push(morceau);
    const texte = Buffer.concat(morceaux).toString('utf8');
    return texte ? JSON.parse(texte) : undefined;
  }
  if (type.includes('multipart/form-data')) {
    // Node 20 sait analyser un multipart entrant via l'API Request/FormData standard.
    const requete = new Request('http://localhost/', { method: 'POST', headers: { 'content-type': type }, body: req, duplex: 'half' });
    return requete.formData();
  }
  return undefined;
}

const serveur = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  // Accès direct autorisé (démo uniquement) ; en production, nginx sert /api en même origine.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  const autorisation = String(req.headers.authorization ?? '');
  const token = autorisation.startsWith('Bearer ') ? autorisation.slice(7) : null;

  let reponse;
  try {
    const corps = await lireCorps(req);
    reponse = backend.traiter({ method: req.method, path: url.pathname.replace(/^\/api/, ''), search: url.searchParams, token, corps });
  } catch (err) {
    console.error(err);
    reponse = { status: 500, body: { detail: 'Erreur interne du serveur de démonstration.' } };
  }

  res.writeHead(reponse.status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(reponse.status === 204 ? '' : JSON.stringify(reponse.body));
});

serveur.listen(PORT, '127.0.0.1', () => {
  console.log(`API de démonstration SunuPrix sur http://127.0.0.1:${PORT}/api`);
  console.log('Comptes : contributeur.demo / admin.demo, mot de passe demo1234');
});
