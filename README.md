# sunuprix-frontend-ci

Frontend de **SunuPrix** : consulter et comparer les prix observés dans les marchés sénégalais (FCFA).
HTML / CSS / JavaScript sans framework, build **Vite**, tests **Vitest**. Le frontend ne parle qu'à l'API
FastAPI via `/api` — **aucune donnée fictive dans l'application**.

## Prérequis
Node.js 20.19 ou plus, npm. Docker pour l'image.

## Lancer en local

Avec le backend FastAPI sur `http://localhost:8000` :
```bash
npm ci
cp .env.example .env
npm run dev               # http://localhost:5173 — /api relayé vers VITE_API_TARGET
```

Sans backend (pour travailler l'interface), un serveur de démonstration expose le même contrat :
```bash
npm run api:demo          # http://127.0.0.1:8000/api, données de démonstration
npm run dev               # dans un second terminal
```
Comptes du serveur de démonstration : `contributeur.demo` et `admin.demo`, mot de passe `demo1234`.

## Contrat d'API
Toutes les routes consommées, leurs formes de réponse et les codes d'erreur sont décrits dans
[`docs/API.md`](docs/API.md), aligné sur le backend réel **`sunuprix/sunuprix-backend-ci`** :
connexion `{ username_or_email, password }` répondant un JWT (le rôle est dedans), création de compte
réelle via `POST /api/auth/register` (`#/inscription`), relevés joints
(`product`, `market`, `area`), contribution en **JSON sans photo** (le backend n'en gère pas),
recherche via `/api/products?q=`. Les points restant à arbitrer sont dans
[`docs/QUESTIONS_API.md`](docs/QUESTIONS_API.md). Le client unique est `src/api/http.js` ; il complète lui-même les
agrégats du catalogue (`category_name`, `markets_count`, `approved_count`, `lowest_observation`)
quand le backend renvoie les tables brutes.

## Tests et build
```bash
npm test         # Vitest (client HTTP réel, branché sur le serveur simulé du contrat)
npm run build    # dist/
```

## Image Docker
```bash
docker build -t sunuprix-frontend .
docker run -p 8080:80 -e BACKEND_URL=http://backend:8000 sunuprix-frontend
```
nginx sert `dist/`, répond `ok` sur `/healthz` (sondes Kubernetes) et relaie `/api/` vers `BACKEND_URL`.

## CI (GitHub Actions)
À chaque push et chaque PR : `npm ci`, `npm test`, `npm run build`, puis build de l'image Docker.
Sur `main` uniquement : publication sur Docker Hub avec les tags `sha-court` et `latest` (secrets
`DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`). `main` est protégée : pas de fusion si la CI est rouge.

## Structure
```
index.html
src/main.js, router.js        point d'entrée, routeur par hash (#/catalogue, #/categories, #/marches, #/comparer/12)
src/api/                      interface.js (seul import des pages), http.js (client de l'API), session.js (JWT)
src/pages/                    une page par fichier
src/components/, utils/       états UI, format FCFA, fraîcheur, géolocalisation, validation
src/styles/                   thème
tests/                        Vitest + faux fetch branché sur le serveur simulé
tools/                        serveur-simule.js (contrat) et serveur-demo.js (HTTP, npm run api:demo)
docs/                         API.md, HYPOTHESES.md, QUESTIONS_API.md, CAPTURES.md + captures/
```

## Qui fait quoi
- **Pages et logique frontend** : binôme Mouhamed Rassoul et Dave Tevos (répartition carte par carte sur le Trello du projet).
- **CI / Docker frontend** : Patrice Dione, Khadidiatou Cissokho, Socrate.

Une branche par tâche (`feat/<page>`), commits `feat:` / `fix:` / `test:` / `docs:` / `ci:` / `chore:`, PR obligatoire vers `main`.
