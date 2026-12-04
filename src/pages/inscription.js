import { api } from '../api/interface.js';
import { setSession } from '../api/session.js';

// Règles du backend (src/schemas.py, UserCreate) revérifiées côté client pour un retour immédiat.
const IDENTIFIANT = /^[A-Za-z0-9_.-]{3,60}$/;

const emailValide = (valeur) => {
  const email = String(valeur ?? '').trim().toLowerCase();
  const [local, domaine] = email.split('@');
  return Boolean(local && domaine && !email.startsWith('@') && !email.endsWith('@') && domaine.includes('.') && email.length >= 5);
};

const champErreur = (nom) => `<p class="champ__erreur" data-erreur="${nom}" role="alert"></p>`;

function valider({ username, email, password, confirmation }) {
  const erreurs = {};
  if (!IDENTIFIANT.test(username)) {
    erreurs.username = '3 à 60 caractères : lettres, chiffres, point, tiret ou souligné.';
  }
  if (!emailValide(email)) erreurs.email = 'Adresse email invalide.';
  if (password.length < 8) erreurs.password = '8 caractères minimum.';
  if (confirmation !== password) erreurs.confirmation = 'Les deux mots de passe ne correspondent pas.';
  return erreurs;
}

export async function render(el) {
  el.innerHTML = `
    <header class="page__tete">
      <p class="page__sur">Compte</p>
      <h1>Créer un compte</h1>
      <p class="lede">Un compte contributeur suffit pour proposer des relevés et suivre leur validation. La consultation reste libre, sans compte.</p>
    </header>
    <div class="formulaire surface">
      <form novalidate>
        <div class="champ">
          <label for="username">Identifiant</label>
          <input id="username" name="username" autocomplete="username" required minlength="3" maxlength="60" />
          ${champErreur('username')}
        </div>
        <div class="champ">
          <label for="email">Adresse email</label>
          <input id="email" name="email" type="email" autocomplete="email" required />
          ${champErreur('email')}
        </div>
        <div class="champ">
          <label for="password">Mot de passe</label>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
          ${champErreur('password')}
        </div>
        <div class="champ">
          <label for="confirmation">Confirmer le mot de passe</label>
          <input id="confirmation" name="confirmation" type="password" autocomplete="new-password" required minlength="8" />
          ${champErreur('confirmation')}
        </div>
        <p class="champ__erreur" data-zone="erreur" role="alert"></p>
        <button type="submit" class="bouton">Créer mon compte</button>
      </form>
      <p class="note">Déjà inscrit ? <a class="lien" href="#/connexion">Se connecter</a></p>
    </div>`;

  const form = el.querySelector('form');
  const bouton = form.querySelector('button[type="submit"]');
  const erreurGlobale = el.querySelector('[data-zone="erreur"]');

  const effacerErreurs = () => {
    for (const p of form.querySelectorAll('[data-erreur]')) p.textContent = '';
    for (const champ of form.querySelectorAll('[aria-invalid]')) champ.removeAttribute('aria-invalid');
    erreurGlobale.textContent = '';
  };

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    effacerErreurs();

    const valeurs = {
      username: form.elements.username.value.trim(),
      email: form.elements.email.value.trim(),
      password: form.elements.password.value,
      confirmation: form.elements.confirmation.value,
    };

    const erreurs = valider(valeurs);
    if (Object.keys(erreurs).length) {
      let premier = null;
      for (const [nom, texte] of Object.entries(erreurs)) {
        form.querySelector(`[data-erreur="${nom}"]`).textContent = texte;
        form.elements[nom].setAttribute('aria-invalid', 'true');
        premier ??= form.elements[nom];
      }
      premier?.focus();
      return;
    }

    bouton.disabled = true;
    bouton.textContent = 'Création…';
    try {
      // Le backend renvoie l'utilisateur mais pas de jeton : on ouvre la session dans la foulée.
      await api.inscrire({ username: valeurs.username, email: valeurs.email, password: valeurs.password });
      const session = await api.login({ username: valeurs.username, password: valeurs.password });
      setSession({ token: session.access_token, user: session.user });
      location.hash = '#/contribuer';
    } catch (err) {
      // 409 : identifiant ou email déjà pris ; sinon message du backend (422 de validation).
      const cible = err?.status === 409 ? form.elements.username : null;
      if (cible) {
        form.querySelector('[data-erreur="username"]').textContent = err.message;
        cible.setAttribute('aria-invalid', 'true');
        cible.focus();
      } else {
        erreurGlobale.textContent = err.message;
      }
    } finally {
      bouton.disabled = false;
      bouton.textContent = 'Créer mon compte';
    }
  });
}
