import { api, USE_MOCK } from '../api/interface.js';
import { clearSession, getUser, setSession } from '../api/session.js';
import { escapeHtml } from '../utils/format.js';

const DESTINATION = { ADMIN: '/admin', CONTRIBUTOR: '/contribuer' };

/** N'accepte qu'un chemin interne : évite une redirection vers un site tiers. */
const retourSur = (retour) => (/^\/(?!\/)/.test(retour ?? '') ? retour : null);

export async function render(el, { query } = {}) {
  const retour = retourSur(query?.get('retour'));
  const utilisateur = getUser();

  if (utilisateur) {
    el.innerHTML = `
      <header class="page__tete">
        <p class="page__sur">Compte</p>
        <h1>Vous êtes connecté</h1>
        <p class="lede">Session ouverte en tant que <strong>${escapeHtml(utilisateur.username)}</strong> (${escapeHtml(utilisateur.role === 'ADMIN' ? 'administrateur' : 'contributeur')}).</p>
      </header>
      <div class="boutons">
        <a class="bouton" href="#${DESTINATION[utilisateur.role] ?? '/catalogue'}">Continuer</a>
        <a class="bouton bouton--secondaire" href="#/catalogue">Retour au catalogue</a>
        <button type="button" class="bouton bouton--secondaire" data-action="deconnexion">Se déconnecter</button>
      </div>`;
    el.querySelector('[data-action="deconnexion"]').addEventListener('click', () => {
      clearSession();
      render(el, { query });
    });
    return;
  }

  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Compte</p>
      <h1>Connexion</h1>
      <p class="lede">La consultation est libre. La connexion est demandée pour proposer un relevé ou modérer la file d'attente.</p>
    </header>
    <div class="formulaire surface">
      <form novalidate>
        <div class="champ">
          <label for="username">Identifiant</label>
          <input id="username" name="username" autocomplete="username" required />
        </div>
        <div class="champ">
          <label for="password">Mot de passe</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required />
        </div>
        <p class="champ__erreur" data-zone="erreur" role="alert"></p>
        <button type="submit" class="bouton">Se connecter</button>
      </form>
      <p class="champ__aide" data-zone="demo" hidden>
        Mode démonstration : <code>contributeur.demo</code> ou <code>admin.demo</code>, mot de passe <code>demo1234</code>.
      </p>
    </div>`;

  const form = el.querySelector('form');
  const erreur = el.querySelector('[data-zone="erreur"]');
  const bouton = form.querySelector('button[type="submit"]');
  const demo = el.querySelector('[data-zone="demo"]');
  demo.hidden = !USE_MOCK;

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erreur.textContent = '';
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;

    if (!username || !password) {
      erreur.textContent = 'Renseignez votre identifiant et votre mot de passe.';
      return;
    }

    bouton.disabled = true;
    bouton.textContent = 'Connexion…';
    try {
      const reponse = await api.login({ username, password });
      setSession({ token: reponse.access_token, user: reponse.user });
      location.hash = `#${retour ?? DESTINATION[reponse.user?.role] ?? '/catalogue'}`;
    } catch (err) {
      erreur.textContent = err.message;
      form.elements.password.value = '';
      form.elements.password.focus();
    } finally {
      bouton.disabled = false;
      bouton.textContent = 'Se connecter';
    }
  });
}
