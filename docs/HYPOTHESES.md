# Hypothèses et décisions prises seules (frontend)

À valider avec M1 (contrats API) et le binôme backend. Chaque ligne peut changer quand le contrat OpenAPI sera figé.

## Organisation
- **Répartition** : le prompt du binôme (Dev A : catalogue, recherche, comparaison ; Dev B : connexion, contribuer, mes contributions, admin) est suivi, alors que le cahier §15 répartit autrement entre M4 et M5. À confirmer avec M1.
- **Dockerfile / CI frontend** : repris de la PR de Patrice Dione (job `build`, Docker Hub, `/healthz`) et adaptés au build Vite : Dockerfile multi-stage, proxy `/api/` dans nginx, tests et build lancés à chaque push sur toutes les branches.
- Les 7 pages existent dès le squelette (contenu « en construction ») pour que chaque branche `feat/<page>` ne modifie que son propre fichier.

## Page d'accueil et thème
- Une page d'accueil (`#/`, `src/pages/accueil.js`) a été ajoutée. Le cahier §15 la mentionne (« home ») pour M4, mais le prompt ne la listait pas.
- Le thème visuel est de type « affiche » : rouge #E40038, fond crème #FAF3E9, encre brune #201408, Anton + Archivo + DM Mono, cartes à ombre rouge décalée. L’accueil a une une rouge animée au défilement (étiquettes de vrais relevés), figée si `prefers-reduced-motion`. **Aucune dépendance ajoutée** : thème en CSS, polices latines auto-hébergées dans `public/fonts/`. Pas de 3D, pas de panier ni de checkout (exclus du périmètre V1).
- Le catalogue est découpé en trois vues (`#/catalogue`, `#/categories`, `#/marches`) reliées par des onglets ; une catégorie s'ouvre via `#/catalogue?category_id=…`.
- Les chiffres de l'accueil (produits, marchés, relevés approuvés) viennent de l'API. Aucun chiffre n'est inventé.
- Les gris du thème respectent le contraste AA sur fond blanc (`--ink-3` = #6b7280).

## Technique
- `src/api/session.js` ajouté (absent de la structure du prompt) : stockage du jeton JWT en sessionStorage.
- **Aucune donnée fictive dans l'application** : les pages n'appellent que `src/api/http.js` (contrat dans `docs/API.md`). Les agrégats du catalogue sont calculés par ce client quand le backend ne les fournit pas.
- `tools/serveur-simule.js` implémente le contrat pour les tests (derrière un faux `fetch`) et pour `npm run api:demo`, qui permet de travailler ou de faire des captures sans backend.
- `ApiError` (status, message, details) est la seule forme d'erreur que voient les pages.
- Un 401 sur toute route sauf `login` vide la session et renvoie vers `#/connexion?retour=…`.
- Les gardes de route redirigent un rôle non autorisé vers le catalogue (ergonomie uniquement).
- Un administrateur ne peut pas soumettre de relevé (rôle `CONTRIBUTOR` requis), conformément à l'annexe A.
- `GET /health` n'est pas appelé par le frontend : aucune page n'en a besoin. Le conteneur frontend expose son propre `/healthz`.
- Dates affichées dans le fuseau `Africa/Dakar` (UTC+0).
- Les URL venant de l'API (`photo_url`) ne sont rendues comme lien que si elles sont `http(s)://`, un chemin interne (`/x`, jamais `//hote` ni `/\hote`) ou une image `data:` : tout le reste est ignoré (`urlSure`).
- « Derniers prix publiés » de l'accueil est trié par date d'observation décroissante (le titre décrit le tri).

## Métier
- « Ancien relevé » : plus de **30 jours** (`SEUIL_ANCIEN_JOURS` dans `src/utils/fraicheur.js`).
- **Pas de photo** : le backend (`sunuprix-backend-ci`) n'a ni colonne `photo_url` ni upload. Le formulaire de contribution n'en propose donc pas ; `urlSure` reste utilisé pour tout `photo_url` qu'un autre déploiement renverrait.
- Champ « source ou note » considéré comme **obligatoire** (cahier §24 : « source/note »).
- Prix en FCFA entiers affichés sans décimales.
- Alertes de modération et badge « corroboré » sont décidés par le backend (`alerts`, `reliability_labels`) : le serveur de démonstration ne fait qu'imiter ces règles (
  écart > 30 % avec la moyenne du produit ; autre relevé à ±10 %).
