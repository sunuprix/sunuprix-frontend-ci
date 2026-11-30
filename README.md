# sunuprix-frontend-ci

Frontend de **SunuPrix** : consulter et comparer les prix observés dans les marchés sénégalais (FCFA).
HTML / CSS / JavaScript sans framework, build **Vite**, tests **Vitest**. Le frontend ne parle qu'à l'API FastAPI via `/api`.

## Prérequis
Node.js 20.19 ou plus, npm. Docker pour l'image.

## Lancer en local
```bash
npm ci
cp .env.example .env      # VITE_USE_MOCK=true : données fictives, aucun backend nécessaire
npm run dev               # http://localhost:5173
```
Mode réel : `VITE_USE_MOCK=false` dans `.env`. Vite relaie alors `/api` vers `VITE_API_TARGET` (par défaut `http://localhost:8000`).

Comptes de démo (mode simulé uniquement) : `contributeur.demo` et `admin.demo`, mot de passe `demo1234`.

## Tests et build
```bash
npm test         # Vitest
npm run build    # dist/
```

## Image Docker
```bash
docker build -t sunuprix-frontend .                              # mode réel
docker build --build-arg VITE_USE_MOCK=true -t sunuprix-frontend .  # démo sans backend
docker run -p 8080:80 -e BACKEND_URL=http://backend:8000 sunuprix-frontend
```
nginx sert `dist/`, répond `ok` sur `/healthz` (sondes Kubernetes) et relaie `/api/` vers `BACKEND_URL`.

## CI (GitHub Actions)
À chaque push et chaque PR : `npm ci`, `npm test`, `npm run build`, puis build de l'image Docker.
Sur `main` uniquement : publication sur Docker Hub avec les tags `sha-court` et `latest` (secrets `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`).
`main` est protégée : pas de fusion si la CI est rouge.

## Structure
```
index.html
src/main.js, router.js        point d'entrée, routeur par hash (#/catalogue, #/categories, #/marches, #/comparer/12)
src/api/                      interface.js (seul import des pages), http.js (réel), mock.js (fictif), session.js (JWT)
src/pages/                    une page par fichier
src/components/, utils/       états UI, format FCFA, fraîcheur, validation
src/styles/                   thème
tests/                        Vitest
docs/                         cahier, HYPOTHESES.md, QUESTIONS_API.md, CAPTURES.md + captures/
```

## Qui fait quoi
- **Pages et logique frontend** : binôme Mouhamed Rassoul et Dave Tevos (répartition carte par carte sur le Trello du projet).
- **CI / Docker frontend** : Patrice Dione, Khadidiatou Cissokho, Socrate.

Une branche par tâche (`feat/<page>`), commits `feat:` / `fix:` / `test:` / `docs:` / `ci:` / `chore:`, PR obligatoire vers `main`.
