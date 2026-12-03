import './styles/fonts.css';
import './styles/main.css';
import { startRouter } from './router.js';
import { getUser, clearSession } from './api/session.js';
import { escapeHtml } from './utils/format.js';
import * as accueil from './pages/accueil.js';
import * as catalogue from './pages/catalogue.js';
import * as categories from './pages/categories.js';
import * as marches from './pages/marches.js';
import * as recherche from './pages/recherche.js';
import * as comparaison from './pages/comparaison.js';
import * as login from './pages/login.js';
import * as inscription from './pages/inscription.js';
import * as contribuer from './pages/contribuer.js';
import * as mesContributions from './pages/mes-contributions.js';
import * as admin from './pages/admin.js';

const routes = [
  { path: '/', title: 'Accueil', render: accueil.render, pleineLargeur: true },
  { path: '/catalogue', title: 'Catalogue', render: catalogue.render },
  { path: '/categories', title: 'Catégories', render: categories.render },
  { path: '/marches', title: 'Marchés', render: marches.render },
  { path: '/recherche', title: 'Recherche', render: recherche.render },
  { path: '/comparer/:id', title: 'Comparaison', render: comparaison.render },
  { path: '/connexion', title: 'Connexion', render: login.render },
  { path: '/inscription', title: 'Créer un compte', render: inscription.render },
  // Le backend autorise CONTRIBUTOR et ADMIN sur ces routes (dependencies.contributor) :
  // on aligne les gardes pour éviter qu'un administrateur soit renvoyé sans explication.
  { path: '/contribuer', title: 'Contribuer', render: contribuer.render, roles: ['CONTRIBUTOR', 'ADMIN'] },
  { path: '/mes-contributions', title: 'Mes contributions', render: mesContributions.render, roles: ['CONTRIBUTOR', 'ADMIN'] },
  { path: '/admin', title: 'Modération', render: admin.render, roles: ['ADMIN'] },
];

// Gardes de route : ergonomie uniquement, le backend contrôle les droits à chaque appel.
function guard(route) {
  if (!route.roles) return null;
  const user = getUser();
  if (!user) return `#/connexion?retour=${encodeURIComponent(location.hash.slice(1))}`;
  return route.roles.includes(user.role) ? null : '#/catalogue';
}

const LIENS = [
  { href: '#/catalogue', label: 'Catalogue', actifs: ['#/catalogue', '#/categories', '#/marches'] },
  { href: '#/recherche', label: 'Recherche' },
  { href: '#/contribuer', label: 'Contribuer', roles: ['CONTRIBUTOR', 'ADMIN'] },
  { href: '#/mes-contributions', label: 'Mes contributions', roles: ['CONTRIBUTOR', 'ADMIN'] },
  { href: '#/admin', label: 'Modération', roles: ['ADMIN'] },
];

function renderNav() {
  const user = getUser();
  const courant = location.hash.split('?')[0];
  const liens = LIENS.filter((l) => !l.roles || l.roles.includes(user?.role))
    .map((l) => {
      const actif = (l.actifs ?? [l.href]).includes(courant);
      return `<a href="${l.href}"${actif ? ' aria-current="page"' : ''}>${l.label}</a>`;
    })
    .join('');
  const compte = user
    ? `<span class="nav__utilisateur">${escapeHtml(user.username)}</span><button type="button" class="bouton bouton--lien" id="deconnexion">Déconnexion</button>`
    : `<a href="#/connexion"${courant === '#/connexion' ? ' aria-current="page"' : ''}>Connexion</a>`;
  const nav = document.getElementById('nav');
  nav.innerHTML = liens + compte;
  nav.querySelector('#deconnexion')?.addEventListener('click', () => {
    clearSession();
    location.hash = '#/catalogue';
    renderNav();
  });
}

// Une session ouverte ou fermée depuis une page (connexion, inscription, déconnexion) doit
// mettre l'en-tête à jour tout de suite, sans attendre la navigation suivante.
window.addEventListener('sunuprix:session', renderNav);

const contenu = document.getElementById('contenu');

startRouter(routes, {
  container: contenu,
  guard,
  onNavigate: (route) => {
    contenu.classList.toggle('contenu--pleine', Boolean(route.pleineLargeur));
    renderNav();
  },
});
