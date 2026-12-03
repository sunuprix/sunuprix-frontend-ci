# Déploiement Kubernetes — SunuPrix

Runbook d'exploitation de la pile : PostgreSQL + backend FastAPI + frontend nginx, plus le Job de
peuplement de la base. Les manifests sont dans [`k8s/`](../k8s).

## 1. Images utilisées

| Image | Tag à utiliser | Origine |
|---|---|---|
| `dijachou/sunuprix-backend` | `30528f6` | commit de `main` du dépôt `sunuprix-backend-ci` |
| `dijachou/sunuprix-frontend` | tag court publié par la CI | commit de `main` du dépôt `sunuprix-frontend-ci` |

Règles :
- **Jamais `latest` seul** : `latest` est réécrit à chaque publication et peut régresser (au 3 déc. 2026,
  `latest` pointait sur `3d80b22`, plus ancien que `main`). Le tag court à 7 caractères est la référence.
- Le tag court correspond à `GITHUB_SHA::7` du commit publié par la CI (onglet **Tags** de la page Docker Hub).
- **État au 3 décembre 2026** : `latest` et `aace901` du frontend ont été construits avant le correctif de
  connexion (ils envoient `{username}` au lieu de `{username_or_email}` → `422`, et n'ont pas d'écran
  d'inscription). Il faut fusionner la PR #4 pour obtenir une image utilisable.

## 2. Prérequis

- Un cluster accessible avec `kubectl` (contexte vérifié : `kubectl config current-context`).
- Le droit de créer un namespace.
- Aucun accès à une base PostgreSQL externe n'est nécessaire : le StatefulSet `db` en fournit une.

## 3. Secrets (à faire avant le premier `apply`)

`k8s/01-secret.yaml` contient des valeurs factices (`CHANGE_ME`). Les remplacer sans jamais les committer :

```bash
kubectl -n sunuprix create secret generic sunuprix-secrets \
  --from-literal=POSTGRES_PASSWORD='<mot de passe>' \
  --from-literal=DATABASE_URL='postgresql+psycopg://sunuprix:<mot de passe>@db:5432/sunuprix' \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)" \
  --dry-run=client -o yaml | kubectl apply -f -
```

Points de vigilance :
- `DATABASE_URL` doit utiliser le schéma **`postgresql+psycopg://`** (psycopg v3), pas `postgresql://`.
- `JWT_SECRET` doit être long et aléatoire ; le changer invalide les jetons en cours.

## 4. Déploiement

```bash
# 1. Namespace, Secret, ConfigMap, Postgres, backend, frontend
kubectl apply -k k8s/

# 2. Attendre que Postgres et le backend soient prêts
kubectl -n sunuprix rollout status statefulset/db --timeout=180s
kubectl -n sunuprix rollout status deployment/backend --timeout=180s
kubectl -n sunuprix rollout status deployment/frontend --timeout=180s

# 3. Remplir le catalogue de démonstration (idempotent, à relancer sans risque)
kubectl apply -f k8s/40-seed-job.yaml
kubectl -n sunuprix logs job/seed-demo

# 4. État des pods
kubectl -n sunuprix get pods
```

Attendu : `db-0`, deux `backend-*` et deux `frontend-*` en `Running` avec `READY 1/1`.

## 5. Vérifier que l'application fonctionne

Les sondes ne suffisent pas : `/health` et `/healthz` répondent même si l'application est inutilisable.
Trois vérifications réelles :

```bash
# Accès local (aucun Ingress n'est fourni par ces manifests)
kubectl -n sunuprix port-forward svc/frontend 8080:80 &

curl -s -o /dev/null -w 'healthz %{http_code}\n' http://localhost:8080/healthz          # 200
curl -s -o /dev/null -w 'api     %{http_code}\n' http://localhost:8080/api/products     # 200 (502 = BACKEND_URL)

# Le contrat de connexion attendu par le backend
curl -s -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username_or_email":"jordie","password":"jordie1234"}'                            # 200 + access_token
```

Un **422 « Field required username_or_email »** signifie que l'image frontend est une version antérieure
au correctif : changer le tag (voir §1), pas la configuration.

## 6. Mettre à jour une image

```bash
# Remplacer latest par le tag court publié (ou éditer k8s/kustomization.yaml puis apply -k)
kubectl -n sunuprix set image deployment/frontend frontend=dijachou/sunuprix-frontend:<tag-court>
kubectl -n sunuprix rollout status deployment/frontend
```

Ne pas modifier le tag dans `30-frontend.yaml` sans mettre aussi `k8s/kustomization.yaml` à jour :
`apply -k` réapplique la valeur de `images:`.

## 7. Retour arrière

```bash
kubectl -n sunuprix rollout undo deployment/frontend
kubectl -n sunuprix rollout history deployment/backend
kubectl -n sunuprix set image deployment/backend backend=dijachou/sunuprix-backend:382fe00   # tag précédent connu
```

Le StatefulSet `db` conserve ses données dans le PVC `data-db-0` : supprimer le namespace supprime la base.

## 8. Dépannage

| Symptôme | Cause probable | Action |
|---|---|---|
| `ImagePullBackOff` | tag inexistant ou fautif | comparer avec l'onglet Tags de Docker Hub, corriger le tag |
| `CrashLoopBackOff` sur `backend` | `DATABASE_URL` refusée par Postgres | `kubectl -n sunuprix logs deploy/backend` : vérifier `+psycopg`, le mot de passe et le Service `db` |
| `pending` sur `db-0` | aucun `StorageClass` par défaut | fournir un PVC/StorageClass, ou remplacer le StatefulSet par une base managée |
| `/api` en 502 | Service `backend` absent ou renommé | le Service **doit** s'appeler `backend` (`BACKEND_URL` par défaut) |
| `401` à la connexion | identifiants refusés ou jeton expiré (8 h) | se reconnecter |
| base vide | Job de seed non lancé | `kubectl apply -f k8s/40-seed-job.yaml` |

## 9. Limites connues

- Pas d'`Ingress` ni de TLS fournis : l'accès se fait par `port-forward` ou par le Service interne.
- PostgreSQL tourne dans le cluster (adapté à la démonstration, pas à une production durable).
- Le backend ne gère **pas** encore l'upload de photos : `UPLOAD_DIR` n'est pas implémenté côté
  `sunuprix-backend-ci`, inutile de le monter aujourd'hui.
- Aucun `HorizontalPodAutoscaler` : les replicas sont fixes (2 backend, 2 frontend).
