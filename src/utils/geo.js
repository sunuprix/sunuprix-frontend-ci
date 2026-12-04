// Distance entre deux points géographiques et position du navigateur.
// L'API peut fournir `latitude` et `longitude` sur chaque marché ; sans elles,
// les pages se rabattent sur la zone (area) et le tri par distance est désactivé.

const RAYON_TERRE_KM = 6371;

/** Nombre exploitable : accepte un nombre ou une chaîne numérique, ignore null / vide. */
export const enNombre = (valeur) =>
  valeur === null || valeur === undefined || valeur === '' ? NaN : Number(valeur);

/** Vrai si l'objet expose des coordonnées exploitables (nombres ou chaînes numériques). */
export const aDesCoordonnees = (point) =>
  Number.isFinite(enNombre(point?.latitude)) && Number.isFinite(enNombre(point?.longitude));

/** Distance à vol d'oiseau (formule de haversine), en kilomètres. */
export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_TERRE_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(km) {
  if (!Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

/**
 * Demande la position au navigateur. Rejette avec un message lisible :
 * refus de l'utilisateur, délai dépassé, ou API absente.
 */
export function obtenirPosition({ timeout = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("La géolocalisation n'est pas disponible dans ce navigateur."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (err) => {
        if (err?.code === 1) reject(new Error('Position refusée. Autorisez la géolocalisation pour trier par distance.'));
        else if (err?.code === 3) reject(new Error('La position a mis trop de temps à répondre.'));
        else reject(new Error('Position indisponible. Réessayez depuis un lieu dégagé.'));
      },
      { enableHighAccuracy: false, timeout, maximumAge: 300_000 },
    );
  });
}
