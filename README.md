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

# Le conteneur doit joindre le backend : les deux sur le même réseau Docker.
docker network create sunuprix 2>/dev/null || true
docker run -d --name backend --network sunuprix -p 8000:8000 <image-du-backend>
docker run --rm -p 8080:80 --network sunuprix -e BACKEND_URL=http://backend:8000 sunuprix-frontend
```
nginx sert `dist/`, répond `ok` sur `/healthz` (sondes Kubernetes) et relaie `/api/` vers `BACKEND_URL`
(sans slash final). Si le backend tourne sur la machine hôte plutôt que dans un conteneur :
`-e BACKEND_URL=http://host.docker.internal:8000` (Docker Desktop ; sur Linux, ajouter
`--add-host=host.docker.internal:host-gateway`). Un conteneur lancé seul, sans backend joignable,
renvoie 502 sur `/api/` et le site affiche « Serveur injoignable » à la connexion.

## Pile complète (Docker Compose)
```bash
docker compose up --build      # Postgres + backend + frontend : site sur http://localhost:8080
docker compose ps              # les trois services doivent être « healthy »
```
`docker-compose.yml` démarre **PostgreSQL 16** (volume `db-data`), le backend FastAPI et le frontend
nginx. Le backend reçoit `DATABASE_URL=postgresql+psycopg://…@db:5432/sunuprix` et un `JWT_SECRET`
de développement ; nginx reçoit `BACKEND_URL=http://backend:8000` et n'est lancé qu'une fois le backend
répondant sur `/health`. Le frontend est sondé sur `/healthz`.
Par défaut le backend vient du Docker Hub (`dijachou/sunuprix-backend:30528f6`) :
```bash
BACKEND_IMAGE=moncompte/sunuprix-backend:<tag> docker compose up
docker build -t sunuprix-backend:latest <chemin-vers-sunuprix-backend-ci>   # ou depuis les sources
```
Remplir la base : `docker compose exec backend python -m src.seed_demo` (idempotent).

## Images publiées (Docker Hub)
Les images sont publiées par la CI uniquement sur `push main`, avec les tags `<sha-court>` et `latest`.
**Le tag court est la référence** : `latest` est réécrit à chaque publication et peut régresser.
Au 3 décembre 2026, les images frontend publiées (`latest`, `3d80b22`, `aace901`) précèdent le correctif
de connexion : elles envoient encore `{username}` et n'ont pas d'écran d'inscription. Il faut fusionner
la branche `feat/pages-frontend` (PR #4) pour qu'une image utilisable soit publiée.

## Kubernetes
Les manifests (`Namespace`, `Secret`, `ConfigMap`, PostgreSQL, `Deployment`/`Service` backend et
frontend, `Job` de seed) sont dans [`k8s/`](k8s) et se déploient par `kubectl apply -k k8s/`.
Procédure complète, vérifications, mise à jour des tags et retour arrière :
[`docs/DEPLOIEMENT.md`](docs/DEPLOIEMENT.md).

## Dépannage : « la connexion ne marche pas »
Trois vérifications suffisent à situer la panne :
```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8080/healthz      # 200 = nginx tourne
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8080/api/products # 200 = backend joignable (502 = BACKEND_URL)
curl -s -X POST http://localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"username_or_email":"jordie","password":"jordie1234"}'                 # 200 = contrat à jour
```
- **422 avec « Field required » sur `username_or_email`** : le site tourne sur une version antérieure
de `main` (avant le 3 décembre 2026), dont le client envoyait `{username}`. Fusionner `main` avec
`feat/pages-frontend` corrige la connexion, la contribution et la recherche.
- **401** : identifiants refusés (normal) ou jeton expiré (8 h) ; se reconnecter.
- **502 / « Serveur injoignable »** : le conteneur ne joint pas le backend (`BACKEND_URL`).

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
public/distill.html           page autonome « Distill » (démo lecture par les machines), servie sur /distill.html
k8s/                          manifests Kubernetes (kustomization, Secret, Postgres, backend, frontend, Job de seed)
docs/                         API.md, HYPOTHESES.md, QUESTIONS_API.md, CAPTURES.md, DEPLOIEMENT.md + captures/
```

## Qui fait quoi
- **Pages et logique frontend** : binôme Mouhamed Rassoul et Dave Tevos (répartition carte par carte sur le Trello du projet).
- **CI / Docker frontend** : Patrice Dione, Khadidiatou Cissokho, Socrate.

Une branche par tâche (`feat/<page>`), commits `feat:` / `fix:` / `test:` / `docs:` / `ci:` / `chore:`, PR obligatoire vers `main`.

## Liens du projet
- Backend : https://github.com/sunuprix/sunuprix-backend-ci
- Frontend : https://github.com/sunuprix/sunuprix-frontend-ci
- Déploiement : https://github.com/sunuprix/sunuprix-deployment-cd
- Image backend : https://hub.docker.com/r/dijachou/sunuprix-backend
- Image frontend : https://hub.docker.com/r/dijachou/sunuprix-frontend
- Tableau Trello : https://trello.com/b/EIsQVfoG/sunuprix-projet-devops-l3-big-data
