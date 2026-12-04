# Captures d'écran — frontend SunuPrix

Captures prises le **1er décembre 2026** sur le serveur Vite local (`npm run dev`), **client HTTP
réel** : chaque écran est rendu à partir d'appels `/api`, aucune donnée n'est codée en dur dans le
frontend. Les réponses viennent du **vrai backend FastAPI** (`sunuprix/sunuprix-backend-ci`) lancé en
local sur SQLite avec `python -m src.seed_demo` : les comptes, les jetons et les données traversent
l'API réelle. Les prix du jeu de démonstration sont **fictifs** (mention « DONNÉE FICTIVE » dans la source).

Fenêtre de **1440 px** de large, thème éditorial crème/encre (Oswald, Newsreader, DM Mono).

Pour reproduire :
```bash
# terminal 1 — backend réel (dépôt sunuprix-backend-ci)
python -m src.seed_demo
python -m uvicorn src.main:app --port 8000
# terminal 2 — frontend
npm ci && npm run dev      # http://localhost:5173, /api relayé vers 8000
```
Sans backend, `npm run api:demo` expose le même contrat (`tools/serveur-simule.js`) avec les comptes
`contributeur.demo` / `admin.demo`, mot de passe `demo1234`.

## 0. Accueil (`#/`)

Hero éditorial, chiffres clés calculés depuis l'API (produits, marchés, relevés approuvés) et
« Derniers prix publiés » triés par date d'observation décroissante.

![Accueil](captures/00-accueil.png)

## 1. Catalogue (`#/catalogue`)

Onglets Produits / Catégories / Marchés, filtre par catégorie, unité, nombre de marchés et de
relevés, plus bas prix avec fraîcheur. Les compteurs sont calculés par `src/api/http.js` à partir de
`/products`, `/categories` et `/prices` (le backend ne les fournit pas).

![Catalogue](captures/01-catalogue.png)

## 1 bis. Catégories (`#/categories`)

Une carte par catégorie : nombre de produits, produits avec relevé et prix le plus bas. Un clic
ouvre le catalogue filtré (`#/catalogue?category_id=4`).

![Catégories](captures/08-categories.png)

## 1 ter. Marchés (`#/marches`)

Marchés, zone, nombre de produits suivis, relevés approuvés et disponibilité de la position
(`latitude` / `longitude` facultatives dans le contrat).

![Marchés](captures/09-marches.png)

## 2. Recherche (`#/recherche?q=huile`)

Recherche par nom (accents et casse ignorés) et catégorie via `GET /api/products?q=&category_id=`,
puis agrégats calculés côté client. Chaque résultat mène à la comparaison.

![Recherche](captures/02-recherche.png)

## 3. Comparaison (`#/comparer/1`)

Relevés approuvés triés par prix croissant, plus bas relevé mis en avant, source et fraîcheur.
Filtre par zone, bouton « Autour de moi » et tri par distance quand l'API fournit la position des
marchés.

![Comparaison](captures/03-comparaison.png)

## 4. Connexion (`#/connexion`)

Formulaire de connexion (`POST /api/auth/login`), erreurs affichées, redirection interne seulement.
Aucun compte de démonstration n'est affiché : l'application ne connaît que les comptes du backend.

![Connexion](captures/04-connexion.png)

## 4 bis. Création de compte (`#/inscription`)

Formulaire d'inscription (`POST /api/auth/register`) : identifiant, email, mot de passe et
confirmation, avec les mêmes contraintes que le backend (3 à 60 caractères, email valide, 8 caractères
minimum). Le compte est **réellement créé** dans la base du backend, puis la session s'ouvre
(`POST /api/auth/login`) et l'application mène à `#/contribuer`. Un identifiant ou un email déjà pris
renvoie `409` et le message s'affiche sous le champ.

![Création de compte](captures/10-inscription.png)

## 5. Contribution (`#/contribuer`)

Produit, marché groupé par zone, prix, date et source (le backend ne gère pas de photo).
Validation côté client avant l'envoi JSON vers `POST /api/prices`.

![Contribution](captures/05-contribuer.png)

## 6. Suivi des contributions (`#/mes-contributions`)

Compteurs par statut et filtre, relevés de l'utilisateur connecté (`GET /api/me/prices`).
Le motif de refus n'est pas encore exposé par cette route (voir `QUESTIONS_API.md`).

![Mes contributions](captures/06-mes-contributions.png)

## 7. Modération admin (`#/admin`)

File d'attente (`GET /api/admin/prices/pending`) avec contributeur, fraîcheur, approbation en un clic
et refus motivé obligatoire (6 relevés en attente au moment de la capture, dont un déposé pour le test).

![Modération](captures/07-moderation.png)

## 8. Chemin de production (3 décembre 2026)

Bundle `npm run build` servi sur `http://127.0.0.1:8080` par un proxy qui reproduit `nginx.conf`
(`/healthz`, `/api/` relayé vers `BACKEND_URL`, repli SPA). Vérifié : `/healthz` → 200, bundle
chargé, `POST /api/auth/login` → 200, redirection `#/contribuer`, puis déconnexion depuis
`#/connexion` qui remet l'en-tête à « Connexion ».

Docker n'étant pas installé sur la machine de vérification (aucun moteur de conteneur, pas de WSL,
pas de nginx), **l'image et nginx n'ont pas été exécutés** : `docker-compose.yml`, le `HEALTHCHECK`
ajouté au Dockerfile et les commandes du README sont fournis mais non testés ici.

Captures à 930 px (largeur du panneau de prévisualisation), mêmes écrans que ci-dessus mais sur le
build de production.

![Connexion sur le build de production](captures/11-connexion-prod.png)

Session contributeur réelle (`jordie`) ouverte via `/api/auth/login`, suivie de ses relevés
(`/api/me/prices`) :

![Session contributeur](captures/12-session-contributeur.png)

Session administrateur (`chef`) sur la file de modération (`/api/admin/prices/pending`) :

![Session administrateur](captures/13-session-admin.png)

## Autres preuves

- **Contrat d'API** : [`API.md`](API.md) — les 13 routes, formes de réponse et codes d'erreur.
- **Tests** : `npm test` — 66 tests, dont les parcours de pages exécutés sur le vrai client HTTP
  branché sur le serveur simulé du contrat, et la déconnexion depuis la page Connexion.
- **Vérification de bout en bout** : front branché sur le vrai backend (connexion, contribution,
  approbation admin) — voir `QUESTIONS_API.md` pour les écarts restants côté backend.
- **Cartes Trello** : https://trello.com/b/EIsQVfoG/sunuprix-projet-devops-l3-big-data

Les écrans backend, Kubernetes et les livrables PDF/PowerPoint ne sont pas couverts par ce dépôt.
