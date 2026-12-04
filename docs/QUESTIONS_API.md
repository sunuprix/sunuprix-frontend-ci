# Points à confirmer avec le backend

Le contrat complet consommé par le frontend est dans [`API.md`](API.md), aligné sur
**`sunuprix/sunuprix-backend-ci`**. Le frontend a été vérifié en lançant réellement ce backend
(FastAPI + SQLite) et en le branchant au front (proxy Vite) : catalogue, comparaison, recherche,
connexion, contribution et modération fonctionnent.

## Écarts constatés côté backend (rien à faire côté frontend)

1. **Pas de photos** : aucune colonne `photo_url`, aucun upload. Le champ « photo de preuve » a été
   retiré du formulaire de contribution (il aurait été silencieusement perdu) et les vues n'affichent
   plus de lien photo. Si la photo revient au cahier, il faut : la colonne, le stockage et le champ
   `photo_url` dans `_record_out`.
2. **La connexion ne renvoie pas d'objet `user`** : seulement `access_token`. Le frontend lit `role`
   dans le JWT et affiche l'identifiant saisi. Une route `GET /api/me` (`UserOut`) simplifierait
   l'affichage et permettrait d'afficher le vrai `username` même si l'on se connecte par email.
3. **Motif de refus invisible pour le contributeur** : `price_reviews.reason` est enregistré mais
   `/api/me/prices` ne l'expose pas. « Mes contributions » affiche donc le statut `REJECTED` sans le
   motif. Ajouter `reason` (dernier avis) à `_record_out` pour les relevés de l'utilisateur.
4. **Aucune alerte dans la file admin** : `_record_out` ne renvoie pas de champ `alerts` ;
   `anomaly_flag` n'existe qu'au moment de la soumission. La modération affiche donc « aucune alerte
   automatique ». Utile : calculer et renvoyer `alerts: string[]` sur `/api/admin/prices/pending`.
5. **`/api/prices/search`** renvoie `{ query, results: [{ product, observations, lowest_observation }] }`,
   pas des produits. Le frontend utilise `/api/products?q=&category_id=` (qui accepte aussi `q`),
   plus simple et cohérent avec le catalogue. La route reste disponible si quelqu'un s'en sert.
6. **`/api/products` n'a pas d'agrégats** (`category_name`, `markets_count`, `approved_count`,
   `lowest_observation`) : le frontend les calcule avec `/categories` et `/prices`. Les fournir côté
   backend supprimerait deux appels par page catalogue/recherche.

## À confirmer

1. **`contributor_username`** : présent sur `/api/admin/prices/pending`, absent d'ailleurs. Utile aussi
   sur `/api/prices` (affichage « proposé par ») et sur `/api/me/prices`.
2. **Pagination** : `/api/prices` accepte `limit`/`offset` (100 par défaut, 500 max). Le frontend ne
   pagine pas encore : au-delà de 500 relevés approuvés, les compteurs du catalogue seraient partiels.
3. **`reliability`** : le frontend n'affiche pas `FRESH` / `RECENT` / `STALE` tel quel ; il calcule la
   fraîcheur depuis `observed_at` avec vos mêmes seuils (`STALE_AFTER_DAYS`). Confirmez les libellés
   français attendus si vous voulez les afficher.
4. **Coordonnées des marchés** : `latitude`/`longitude` sont nullable. Renseignées, le tri par distance
   et « Autour de moi » s'activent ; sinon le frontend se rabat sur le filtre par `area`.
5. **Inscription** : `POST /api/auth/register` existe et le frontend l'utilise (`#/inscription` depuis le
   1er décembre 2026). Deux points à confirmer : le rôle est imposé à `CONTRIBUTOR` (aucun moyen de
   créer un administrateur, c'est cohérent mais à valider), et la réponse ne contient pas de jeton —
   le frontend se reconnecte donc juste après (une réponse `{ access_token }` éviterait ce second appel).
   Pas d'email de confirmation ni de réinitialisation de mot de passe côté backend.
