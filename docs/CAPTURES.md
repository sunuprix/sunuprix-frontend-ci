# Captures d'écran — frontend SunuPrix

Captures prises le **1er décembre 2026** sur le serveur Vite local (`npm run dev`), **client HTTP
réel** : chaque écran est rendu à partir d'appels `/api`, aucune donnée n'est codée en dur dans le
frontend. Faute de backend déployé, les réponses viennent du serveur de démonstration `npm run api:demo`
(`tools/serveur-simule.js`, même contrat que `docs/API.md`) : **les prix affichés sont fictifs**.

Fenêtre de **1440 px** de large, thème éditorial crème/encre (Oswald, Newsreader, DM Mono).

Pour reproduire :
```bash
npm ci
npm run api:demo      # terminal 1 — http://127.0.0.1:8000/api
npm run dev           # terminal 2 — http://localhost:5173
```
Comptes du serveur de démonstration : `contributeur.demo` et `admin.demo`, mot de passe `demo1234`.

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

Recherche par nom (accents et casse ignorés) et catégorie via `GET /api/products?q=&category_id=` ; repli
automatique sur le catalogue si la route n'est pas déployée. Chaque résultat mène à la comparaison.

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

## 5. Contribution (`#/contribuer`)

Produit, marché groupé par zone, prix, date et source (le backend ne gère pas de photo).
Validation côté client avant l'envoi JSON vers `POST /api/prices`.

![Contribution](captures/05-contribuer.png)

## 6. Suivi des contributions (`#/mes-contributions`)

Compteurs par statut et filtre ; le motif de refus n'est pas encore exposé par l'API (voir QUESTIONS_API)
(`GET /api/me/prices`). La capture est limitée au haut de la liste.

![Mes contributions](captures/06-mes-contributions.png)

## 7. Modération admin (`#/admin`)

File d'attente (`GET /api/admin/prices/pending`) avec alertes d'écart, approbation en un clic et
refus motivé obligatoire. Capture limitée aux premières cartes (9 relevés en attente).

![Modération](captures/07-moderation.png)

## Autres preuves

- **Contrat d'API** : [`API.md`](API.md) — les 12 routes, formes de réponse et codes d'erreur.
- **Tests** : `npm test` — 49 tests, dont les parcours de pages exécutés sur le vrai client HTTP
  branché sur le serveur simulé du contrat.
- **Cartes Trello** : https://trello.com/b/EIsQVfoG/sunuprix-projet-devops-l3-big-data

Les écrans backend, Kubernetes et les livrables PDF/PowerPoint ne sont pas couverts par ce dépôt.
