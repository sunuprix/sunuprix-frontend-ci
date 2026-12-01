# Captures d'écran — frontend SunuPrix

Captures prises le **30 novembre 2026** sur le serveur Vite local (`npm run dev`), en **mode démonstration** (`VITE_USE_MOCK=true`, données fictives), fenêtre de **1440 px** de large, thème éditorial crème/encre (Oswald, Newsreader, DM Mono). Aucune donnée réelle n'y figure.

Pour reproduire : `npm ci`, `npm run dev`, puis ouvrir `http://localhost:5173`. Comptes de démo : `contributeur.demo` et `admin.demo`, mot de passe `demo1234`.

## 1. Catalogue (`#/catalogue`)

Onglets Produits / Catégories / Marchés, filtre par catégorie, unité, nombre de marchés et de relevés, plus bas prix avec fraîcheur.

![Catalogue](captures/01-catalogue.png)

## 1 bis. Catégories (`#/categories`)

Une carte par catégorie : nombre de produits, produits avec relevé et prix le plus bas. Un clic ouvre le catalogue filtré.

![Catégories](captures/08-categories.png)

## 1 ter. Marchés (`#/marches`)

Marchés, zone, nombre de produits suivis, relevés approuvés et disponibilité de la position (tri par distance).

![Marchés](captures/09-marches.png)

## 2. Recherche (`#/recherche?q=huile`)

Recherche par nom (accents et casse ignorés) et catégorie ; chaque résultat mène à la comparaison.

![Recherche](captures/02-recherche.png)

## 3. Comparaison (`#/comparer/1`)

Relevés approuvés triés par prix croissant, plus bas relevé mis en avant, source et fraîcheur. Filtre par zone, bouton « Autour de moi » et tri par distance quand la position des marchés est fournie par l'API.

![Comparaison](captures/03-comparaison.png)

## 4. Connexion (`#/connexion`)

Formulaire de connexion, erreurs affichées, redirection interne seulement. Le bloc de comptes de démonstration n'apparaît qu'en mode simulé.

![Connexion](captures/04-connexion.png)

## 5. Contribution (`#/contribuer`)

Produit, marché groupé par zone, prix, date, source et photo facultative (JPEG/PNG/WebP, 5 Mo). Validation côté client avant l'envoi multipart.

![Contribution](captures/05-contribuer.png)

## 6. Suivi des contributions (`#/mes-contributions`)

Compteurs par statut, filtre, tableau avec motif de refus et lien vers la photo. La capture est limitée au haut de la liste (42 relevés de démonstration).

![Mes contributions](captures/06-mes-contributions.png)

## 7. Modération admin (`#/admin`)

File d'attente avec alertes d'écart, approbation en un clic et refus motivé obligatoire. Capture limitée aux premières cartes (9 relevés en attente).

![Modération](captures/07-moderation.png)

## Autres preuves

- **PR frontend** : https://github.com/sunuprix/sunuprix-frontend-ci/pull/3 (CI GitHub Actions verte, `npm test` 43 tests, `npm run build`).
- **Cartes Trello** : les quatre cartes frontend sont en colonne `Review/Test` avec un commentaire de suivi — https://trello.com/b/EIsQVfoG/sunuprix-projet-devops-l3-big-data

Les écrans backend, Kubernetes et les livrables PDF/PowerPoint ne sont pas couverts par ce dépôt.
