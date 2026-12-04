// Seul point d'entrée des pages vers l'API : le client réel (src/api/http.js), sans données fictives.
import * as http from './http.js';
import { clearSession } from './session.js';

export { ApiError } from './http.js';

export const METHODES = [
  'getCategories',
  'getMarkets',
  'getProducts',
  'getPrices',
  'comparePrices',
  'searchPrices',
  'inscrire',
  'login',
  'submitPrice',
  'getMyPrices',
  'getPendingPrices',
  'approvePrice',
  'rejectPrice',
];

// Un 401 hors connexion = jeton absent ou expiré : on déconnecte et on renvoie vers la connexion.
export const api = Object.fromEntries(
  METHODES.map((nom) => [
    nom,
    async (...args) => {
      try {
        return await http[nom](...args);
      } catch (err) {
        if (err?.status === 401 && nom !== 'login') {
          clearSession();
          location.hash = `#/connexion?retour=${encodeURIComponent(location.hash.slice(1))}`;
        }
        throw err;
      }
    },
  ]),
);
