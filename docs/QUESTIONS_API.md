# Contrat d'API : décisions prises et points à confirmer

Le contrat complet consommé par le frontend est dans [`API.md`](API.md). Le frontend ne contient
plus aucune donnée fictive : il appelle `src/api/http.js`, qui suit ce contrat. Les points ci-dessous
sont les seuls qui restent à arbitrer avec M1 / le backend.

## Décidé côté frontend (aucune action backend requise)

1. **Agrégats du catalogue** : `GET /api/products` peut renvoyer la table brute
   `{ id, name, category_id, unit, active }`. Le frontend calcule `category_name`,
   `markets_count`, `approved_count` et `lowest_observation` à partir de `/categories` et `/prices`.
   Si le backend les fournit un jour, ils sont utilisés tels quels (aucun appel supplémentaire).
2. **Recherche** : `GET /api/prices/search?q=` est utilisé en priorité et doit renvoyer des
   **produits**. S'il répond `404`, le frontend filtre `/products` localement : la page reste
   fonctionnelle même si la route n'est pas encore déployée.
3. **Localisation** : `latitude` / `longitude` restent **facultatives** sur `markets`. Présentes →
   tri par distance ; absentes → filtre par `area` seulement, option distance désactivée.
4. **Photos** : `photo_url` accepté en URL `http(s)`, chemin relatif ou `data:image/`. Une URL signée
   expirée donne simplement un lien mort, pas une erreur de page.
5. **Erreurs** : le frontend lit `detail` (chaîne ou tableau FastAPI) et retombe sur un message par
   code HTTP. `401` sur une route protégée vide la session et renvoie vers `#/connexion?retour=…`.

## À confirmer avec le backend

1. **`POST /api/auth/login`** : le frontend envoie du JSON `{ username, password }`, puis rejoue la
   même connexion en `application/x-www-form-urlencoded` si le backend répond `415`/`422` : les deux
   styles FastAPI fonctionnent. Reste à confirmer : la réponse contient-elle le rôle ? Le frontend
   l'accepte dans `user` / `utilisateur`, ou le lit dans le JWT (`role`, `roles[0]`, `scope`). Si le
   jeton n'est pas un JWT lisible et qu'aucun objet `user` n'est renvoyé, il faut exposer
   `GET /api/me` — sinon le rôle est inconnu et les pages protégées restent fermées.
2. **Jointures des relevés** : si `/prices`, `/prices/compare`, `/me/prices` et
   `/admin/prices/pending` ne renvoient pas `product_name`, `unit`, `market_name` et `market_area`,
   le frontend les complète lui-même depuis `/products` et `/markets` (une paire d'appels
   supplémentaire, seulement si nécessaire). `contributor_username`, lui, ne peut pas être déduit :
   sans lui, la modération affiche « proposé par inconnu ».
3. **`alerts` de la file admin** : le frontend affiche `alerts: string[]` tel quel. Confirmez les
   règles (le serveur de démonstration utilise un écart > 30 % avec la moyenne du produit).
4. **Doublons** : `409` sur `POST /api/prices` pour un même produit / marché / prix / jour / auteur.
   Confirmez la clé exacte pour que le message affiché soit juste.
5. **Taille de photo** : 5 Mo et JPEG/PNG/WebP côté frontend (`413` attendu au-delà).
6. **Modération** : `409` si le relevé a déjà été modéré, `422` si le motif de refus est vide.
