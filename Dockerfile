# Étape 1 : build Vite (index.html + src/ -> dist/)
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# false = vrai backend via /api ; true = données fictives (démo sans backend)
ARG VITE_USE_MOCK=false
ENV VITE_USE_MOCK=$VITE_USE_MOCK
RUN npm run build

# Étape 2 : nginx sert dist/ et relaie /api vers le backend
FROM nginx:1.27-alpine
# L'image nginx officielle passe les fichiers templates/*.template à envsubst au démarrage.
ENV BACKEND_URL=http://backend:8000
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
