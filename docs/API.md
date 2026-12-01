# Contrat d'API consommé par le frontend

Toutes les requêtes passent par **`/api`** (même origine : proxy Vite en dev, nginx en production).
Le frontend n'appelle **que** les routes ci-dessous : tout le reste est du ressort du backend.

- Client unique : [`src/api/http.js`](../src/api/http.js). Aucune donnée en dur dans l'application.
- Erreurs : `{ "detail": "message" }` (FastAPI) ou `{ "detail": [{ "msg", "loc" }] }` pour la validation.
- Authentification : en-tête `Authorization: Bearer <jeton>` sur les routes protégées.
- Dates : ISO 8601 avec fuseau (`2026-11-30T18:26:00Z`), affichées en `Africa/Dakar`.
- Prix : entiers en **FCFA**.

## Routes

| Méthode | Route | Auth | Rôle | Usage frontend |
| --- | --- | --- | --- | --- |
| GET | `/api/categories` | — | — | Catalogue (chips), catégories, recherche |
| GET | `/api/markets` | — | — | Contribution (sélecteur), marchés, comparaison |
| GET | `/api/products?category_id=` | — | — | Catalogue, catégories, contribution |
| GET | `/api/prices?product_id=&market_id=` | — | — | Accueil, marchés, agrégats |
| GET | `/api/prices/compare/{product_id}` | — | — | Page comparaison |
| GET | `/api/prices/search?q=&category_id=` | — | — | Page recherche |
| POST | `/api/auth/login` | — | — | Connexion |
| POST | `/api/prices` | oui | `CONTRIBUTOR` | Proposer un relevé |
| GET | `/api/me/prices` | oui | `CONTRIBUTOR` | Mes contributions |
| GET | `/api/admin/prices/pending` | oui | `ADMIN` | File de modération |
| POST | `/api/admin/prices/{id}/approve` | oui | `ADMIN` | Modération |
| POST | `/api/admin/prices/{id}/reject` | oui | `ADMIN` | Modération |

### GET /api/categories

```json
[{ "id": 1, "name": "Céréales" }]
```

### GET /api/markets

```json
[{ "id": 1, "name": "Marché Sandaga", "area": "Dakar Plateau", "active": true,
   "latitude": 14.6708, "longitude": -17.4381 }]
```

`latitude` / `longitude` sont **facultatives**. Sans elles, le bouton « Autour de moi » et le tri par
distance sont désactivés avec une explication ; l'interface se rabat sur le filtre par `area`.

### GET /api/products?category_id=

La table du cahier §12, sans agrégats :

```json
[{ "id": 1, "name": "Riz brisé parfumé", "category_id": 1, "unit": "kg", "active": true }]
```

Le frontend complète chaque produit avec `category_name`, `markets_count`, `approved_count` et
`lowest_observation` à partir de `/categories` et `/prices` (voir « Agrégats » ci-dessous).

### GET /api/prices?product_id=&market_id=

Relevés **APPROVED uniquement** (les deux filtres sont facultatifs), avec les jointures nécessaires
à l'affichage :

```json
[{
  "id": 4, "product_id": 1, "product_name": "Riz brisé parfumé", "unit": "kg",
  "market_id": 4, "market_name": "Marché Thiaroye", "market_area": "Pikine",
  "price": 575, "observed_at": "2026-10-22T17:26:00.000Z",
  "source_note": "Observation directe", "photo_url": null,
  "status": "APPROVED", "reason": null,
  "contributor_username": "contributeur.demo", "created_at": "2026-10-22T18:26:00.000Z",
  "reliability_labels": ["CORROBORE"]
}]
```

`reliability_labels` : `CORROBORE` (au moins un autre relevé approuvé du produit à ±10 %) et
`PHOTO`. Un libellé inconnu est affiché tel quel ; un tableau vide est accepté.

`photo_url` : URL publique, relative ou signée, ou `null`. Le frontend n'accepte que `http(s)://`,
un chemin commençant par `/`, ou une image `data:`.

### GET /api/prices/compare/{product_id}

```json
{ "product": { "id": 1, "name": "…", "category_id": 1, "unit": "kg" },
  "observations": [ "…relevés APPROVED triés par prix croissant…" ],
  "lowest_observation": "…premier des observations, ou null…" }
```

`404` si le produit est inconnu. Le frontend complète `product` comme au catalogue.

### GET /api/prices/search?q=&category_id=

Renvoie des **produits** (même forme que `/api/products`, agrégats facultatifs).
`422` si `q` est vide. Route **facultative** : si elle répond `404`, le frontend filtre `/products`
localement (accents et casse ignorés), sans dégrader la page recherche.

### POST /api/auth/login

Corps JSON `{ "username", "password" }`.

```json
{ "access_token": "…", "token_type": "bearer",
  "user": { "id": 1, "username": "…", "role": "CONTRIBUTOR" } }
```

`role` ∈ `CONTRIBUTOR` | `ADMIN`. `401` si les identifiants sont faux.

Le frontend envoie d'abord ce corps JSON. Si le backend refuse (`422`/`415`), il **rejoue la même
connexion en `application/x-www-form-urlencoded`** (`username`/`password`), ce qui couvre
`OAuth2PasswordRequestForm` de FastAPI : un compte réel fonctionne donc quel que soit le style choisi
par le backend. Un `401` n'est jamais rejoué. Le frontend exige `user.role` : si le backend renvoie
seulement le jeton, il faut ajouter `GET /api/me` (voir `QUESTIONS_API.md`).
Il n'y a **aucune inscription** dans le frontend : les comptes sont créés côté backend.

### POST /api/prices

`multipart/form-data` : `product_id`, `market_id`, `price`, `observed_at` (ISO 8601),
`source_note`, `photo` (facultatif).

`201` → `{ "id": 12, "status": "PENDING", "message": "…" }`. `409` si doublon, `422` si invalide
(prix ≤ 0, date future ou illisible, produit/marché inconnu), `413` si la photo est trop lourde.

### GET /api/me/prices — GET /api/admin/prices/pending

Liste de relevés (même forme que `/api/prices`, tous statuts confondus : `PENDING`, `APPROVED`,
`REJECTED` avec `reason`). La file admin ajoute `alerts: string[]` (écart inhabituel, etc.).
`401` sans jeton, `403` si le rôle ne correspond pas.

### POST /api/admin/prices/{id}/approve — POST /api/admin/prices/{id}/reject

`approve` sans corps. `reject` avec `{ "reason": "…" }` (obligatoire, `422` sinon).
`200` → `{ "id", "status", "reason" }` ; `404` si inconnu ; `409` si le relevé est déjà modéré.

## Agrégats calculés par le frontend

Le backend ne fournit pas les compteurs du catalogue ; `src/api/http.js` les dérive de
`/api/categories` et `/api/prices` **uniquement si l'API ne les renvoie pas déjà** :

| Champ | Calcul |
| --- | --- |
| `category_name` | nom de la catégorie via `category_id` |
| `markets_count` | nombre de marchés distincts parmi les relevés APPROVED du produit |
| `approved_count` | nombre de relevés APPROVED du produit |
| `lowest_observation` | relevé APPROVED au prix minimal → `{ price, observed_at, market_name }`, sinon `null` |

Dès qu'un produit expose ces quatre champs, rien n'est recalculé : le backend peut donc les fournir
plus tard (meilleure performance) sans modifier le frontend.

## Tolérances acceptées par le client

Le front s'adapte sans modification côté backend à ces variantes (utile si M1 livre un contrat
légèrement différent) :

| Variante backend | Ce que fait le front |
| --- | --- |
| Tableau direct **ou** objet enveloppé `{ items }`, `{ data }`, `{ results }`, `{ resultats }` | déballé automatiquement |
| Relevé sans jointures (`product_name`, `unit`, `market_name`, `market_area` absents) | complétés depuis `/products` et `/markets`, **une seule paire d'appels** et seulement si nécessaire |
| `price` en chaîne (`"575"`) | converti en nombre |
| `status` absent | considéré `APPROVED` |
| `access_token` **ou** `token` / `jwt` | même chose |
| `user` **ou** `utilisateur` absent | infos lues dans le JWT (`sub`, `username`, `role`, `roles[0]`, `scope`) |
| Rôle `admin`, `administrateur`, `ADMINISTRATOR`… | normalisé en `ADMIN` ; tout autre rôle en `CONTRIBUTOR` |
| `alerts` en objets `{ message }` | affichés comme texte |
| `/prices/search` absente (404) | repli local sur `/products` |

Seule exigence ferme : la réponse de connexion doit contenir un jeton exploitable (JWT lisible) ou un
objet `user`, sinon le rôle est inconnu et les pages protégées restent fermées.

## Vérification locale sans backend

```bash
npm run api:demo   # http://127.0.0.1:8000/api — même contrat, données de démonstration
npm run dev        # Vite relaie /api vers http://localhost:8000
```

`tools/serveur-simule.js` implémente ce contrat ; les tests l'utilisent derrière un faux `fetch`,
ce qui exerce réellement `src/api/http.js` (méthode, chemin, jeton, multipart, codes d'erreur).
