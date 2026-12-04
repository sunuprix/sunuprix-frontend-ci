# Étape 1 : build Vite (index.html + src/ -> dist/)
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Le build appelle l'API réelle via /api (relayée par nginx vers BACKEND_URL).
RUN npm run build

# Étape 2 : nginx sert dist/ et relaie /api vers le backend
FROM nginx:1.27-alpine
# L'image nginx officielle passe les fichiers templates/*.template à envsubst au démarrage.
ENV BACKEND_URL=http://backend:8000
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
# Sonde de sante : la même route que Kubernetes/Compose (/healthz).
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O - http://127.0.0.1/healthz || exit 1
