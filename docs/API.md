# Contrat d'API consommé par le frontend

Référence : **`sunuprix/sunuprix-backend-ci`** (`src/main.py`, `src/schemas.py`, branche `main`), vérifié en
lançant réellement le backend FastAPI (SQLite) puis le frontend branché dessus (proxy Vite).

- Toutes les requêtes passent par **`/api`** (même origine : proxy Vite en dev, nginx en production).
- Client unique : [`src/api/http.js`](../src/api/http.js). Aucune donnée en dur dans l'application.
- Erreurs : `{ "detail": "message" }` (FastAPI) ou `{ "detail": [{ "msg", "loc" }] }` pour la validation.
- Authentification : en-tête `Authorization: Bearer <JWT>` sur les routes protégées.
- Le JWT est un HS256 signé côté backend ; il contient `sub` (id utilisateur), `role`, `iat`, `exp`.
- Dates : ISO 8601 avec fuseau, affichées en `Africa/Dakar`. Prix : entiers en **FCFA**.
- **Le backend ne gère pas de photo** : pas d'upload, pas de colonne `photo_url`.

## Routes utilisées

| Méthode | Route | Auth | Usage frontend |
| --- | --- | --- | --- |
| GET | `/api/categories` | — | Catalogue (chips), catégories, recherche |
| GET | `/api/markets` | — | Contribution (sélecteur), marchés, comparaison |
| GET | `/api/products?category_id=&q=` | — | Catalogue, catégories, recherche, contribution |
| GET | `/api/prices?product_id=&market_id=&limit=&offset=` | — | Accueil, marchés, agrégats |
| GET | `/api/prices/compare/{product_id}` | — | Page comparaison |
| POST | `/api/auth/register` | — | Création de compte (`#/inscription`) |
| POST | `/api/auth/login` | — | Connexion |
| POST | `/api/prices` | oui (contributor) | Proposer un relevé |
| GET | `/api/me/prices` | oui (contributor) | Mes contributions |
| GET | `/api/admin/prices/pending` | oui (admin) | File de modération |
| POST | `/api/admin/prices/{id}/approve` | oui (admin) | Modération |
| POST | `/api/admin/prices/{id}/reject` | oui (admin) | Modération |

Non utilisées par le frontend (présentes côté backend) : `/health`,
`GET /api/prices/search`, et les routes d'administration des référentiels
(`/api/admin/categories|products|markets`).

### POST /api/auth/register

```json
{ "username": "awa.diallo", "email": "awa.diallo@example.com", "password": "…" }
```

→ `201`

```json
{ "id": 7, "username": "awa.diallo", "email": "awa.diallo@example.com", "role": "CONTRIBUTOR",
  "created_at": "2026-12-01T23:40:00Z" }
```

- Contraintes du backend (`UserCreate`) : `username` 3 à 60 caractères `[A-Za-z0-9_.-]`, `email` avec un
  `@` et un domaine contenant un point (mis en minuscules), `password` 8 à 128 caractères.
- **Le rôle est imposé côté backend** (`CONTRIBUTOR`) : il ne peut pas être choisi par le client.
- `409` `"Username ou email déjà utilisé"` (identifiant **ou** email), `422` sur valeurs invalides.
- **La réponse ne contient pas de jeton** : le frontend enchaîne `POST /api/auth/login` avec les mêmes
  identifiants pour ouvrir la session, puis redirige vers `#/contribuer`.

### POST /api/auth/login

```json
{ "username_or_email": "chef", "password": "…" }
```

→ `200`

```json
{ "access_token": "<JWT HS256>", "token_type": "bearer", "expires_in": 28800 }
```

- `401` si les identifiants sont faux.
- **La réponse ne contient pas d'objet `user`** : le rôle est lu dans le JWT (`role`), le nom affiché est
  l'identifiant saisi. Le frontend envoie aussi `username` (démonstrateur) et rejoue la requête en
  `x-www-form-urlencoded` si le backend répond `415`/`422` (style `OAuth2PasswordRequestForm`).

### GET /api/products

```json
[{ "id": 1, "name": "Riz brisé parfumé", "category_id": 1, "unit": "kg", "active": true }]
```

`q` filtre sur le nom (insensible à la casse côté SQL ; le frontend filtre aussi accents/casse).
Le frontend ajoute `category_name`, `markets_count`, `approved_count` et `lowest_observation`
(voir « Agrégats »).

### GET /api/prices

Relevés **APPROVED uniquement** (100 par défaut, `limit` ≤ 500) :

```json
[{
  "id": 4, "product_id": 1, "market_id": 4, "contributor_id": 2,
  "product": "Riz brisé parfumé", "market": "Marché Thiaroye",
  "area": "Pikine", "zone": "Pikine", "unit": "kg", "price": 575,
  "observed_at": "2026-11-30T10:00:00Z", "source_note": "Observation directe",
  "status": "APPROVED", "created_at": "2026-11-30T11:00:00Z",
  "reliability": "FRESH", "age_days": 1
}]
```

- Noms joints dans `product` / `market` (chaînes), zone dans `area` / `zone`.
- `reliability` : `FRESH` (≤ 7 j), `RECENT` (≤ `STALE_AFTER_DAYS`, 30 j), `STALE`.
- Le frontend normalise tout en `product_name` / `market_name` / `market_area` et calcule la fraîcheur
  depuis `observed_at`.

### GET /api/prices/compare/{product_id}

```json
{ "product": { "id": 1, "name": "…", "unit": "kg" },
  "observations": ["…relevés APPROVED triés par prix croissant…"],
  "lowest_observation": "…premier des observations, ou null…",
  "notice": "Prix observés et datés; ils ne garantissent pas le prix actuel." }
```

`404` si le produit est inconnu ou inactif. `product` ne contient **pas** `category_id` : le frontend le
récupère dans `/products` pour afficher la catégorie et compléter les compteurs.

### POST /api/prices — contribution

`Content-Type: application/json`

```json
{ "product_id": 3, "market_id": 3, "price": 410,
  "observed_at": "2026-11-30T18:26:00Z", "source_note": "Affichage sur l'étal" }
```

`201` → `{ "id": 12, "status": "PENDING", "message": "…", "anomaly_flag": false }`.
`409` si doublon (même produit / marché / contributeur / prix / jour), `422` si prix ≤ 0, date future,
produit ou marché inconnu ou inactif. **Aucun multipart, aucune photo.**

### GET /api/me/prices — GET /api/admin/prices/pending

Même forme que `/api/prices`, tous statuts confondus (`PENDING`, `APPROVED`, `REJECTED`).
La file admin ajoute `contributor_username`. `401` sans jeton, `403` si le rôle ne correspond pas.
Le motif de refus n'est pas exposé par ces routes (voir `QUESTIONS_API.md`).

### POST /api/admin/prices/{id}/approve — POST /api/admin/prices/{id}/reject

`approve` sans corps. `reject` avec `{ "reason": "…" }` (2 à 2000 caractères, `422` sinon).
`200` → `{ "id", "status", "message" }` ; `404` si inconnu ; `409` si le relevé n'est plus `PENDING`.

## Agrégats calculés par le frontend

Le backend ne fournit pas les compteurs du catalogue ; `src/api/http.js` les dérive de `/categories`
et `/prices` **uniquement si l'API ne les renvoie pas déjà** :

| Champ | Calcul |
| --- | --- |
| `category_name` | nom de la catégorie via `category_id` |
| `markets_count` | nombre de marchés distincts parmi les relevés APPROVED du produit |
| `approved_count` | nombre de relevés APPROVED du produit |
| `lowest_observation` | relevé APPROVED au prix minimal → `{ price, observed_at, market_name }`, sinon `null` |

Dès qu'un produit expose ces quatre champs, rien n'est recalculé.

## Tolérances acceptées par le client

En plus du contrat ci-dessus, le client accepte (utile pour les autres branches du backend et le
démonstrateur) : tableaux enveloppés `{ items | data | results }`, `token`/`jwt` au lieu de
`access_token`, `user`/`utilisateur` fourni en plus du jeton, rôle en minuscules
(`admin`, `administrateur`, `contributor`…), relevés sans jointures (noms complétés par le client),
`price` en chaîne, `status` absent (traité comme `APPROVED`), `alerts` en objets `{ message }`.

## Vérification locale sans backend

```bash
npm run api:demo   # http://127.0.0.1:8000/api — même contrat, données de démonstration
npm run dev        # Vite relaie /api vers http://localhost:8000
```

`tools/serveur-simule.js` implémente ce contrat ; les tests l'utilisent derrière un faux `fetch`,
ce qui exerce réellement `src/api/http.js` (méthode, chemin, jeton, JSON, codes d'erreur).
