// Libellé et badge d'un statut de relevé, partagés par le suivi et la modération.
export const LIBELLES_STATUT = {
  PENDING: 'En attente',
  APPROVED: 'Approuvé',
  REJECTED: 'Refusé',
};

const CLASSES = {
  PENDING: 'badge--alerte',
  APPROVED: 'badge--succes',
  REJECTED: 'badge--erreur',
};

export const badgeStatut = (statut) =>
  `<span class="badge ${CLASSES[statut] ?? ''}">${LIBELLES_STATUT[statut] ?? String(statut ?? '')}</span>`;
