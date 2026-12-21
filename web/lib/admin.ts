import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';

export type Role = 'super_admin' | 'admin' | 'content' | 'finance';
export const ROLES: Record<Role, { label: string; can: string }> = {
  super_admin: { label: 'Super administrateur', can: "Tout, dont l'équipe" },
  admin: { label: 'Administrateur', can: "Tout, sauf changer l'équipe" },
  content: { label: 'Contenu', can: 'Candidats, photos, disciplines, partenaires' },
  finance: { label: 'Finance', can: 'Paiements, dossiers à vérifier, recette' }
};
export const STATUS: Record<string, string> = {
  draft: 'Brouillon, site non visible', published: 'Publié, votes à venir', voting_open: 'Votes ouverts',
  voting_closed: 'Votes clos', archived: 'Archivé'
};
export const ORDER_STATUS: Record<string, string> = {
  pending: 'En attente', paid: 'Payée', failed: 'Refusée', cancelled: 'Annulée', expired: 'Expirée', refunded: 'Remboursée', disputed: 'Contestée'
};

let client: SupabaseClient | undefined;
/** Les droits sont appliqués par la base (RLS), jamais par cet écran. */
export const sb = () =>
  (client ??= createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'fiveschool_admin', flowType: 'implicit' } }));

/** Met à jour le site public sans attendre. En cas d'échec, il se met à jour seul en 30 secondes. */
export async function refreshSite() {
  const { data } = await sb().auth.getSession();
  if (data.session) await fetch('/admin/actualiser', { method: 'POST', headers: { authorization: `Bearer ${data.session.access_token}` } }).catch(() => {});
}

const MESSAGES: Record<string, string> = {
  ACCES_REFUSE: "Votre rôle ne permet pas cette action.",
  MOTIF_OBLIGATOIRE: 'Écrivez un motif.',
  DOSSIER_DEJA_CLASSE: 'Ce dossier est déjà classé.',
  DOSSIER_NON_CREDITABLE: "Ce dossier ne peut pas être crédité. Classez-le et remboursez le paiement si besoin.",
  COMMANDE_NON_PAYEE: "Cette commande n'est pas payée, ou ses voix sont déjà retirées.",
  NUMERO_INTROUVABLE: "Ce numéro n'est plus bloqué.",
  VOTE_NON_CLOS: 'Désignez les lauréats après la clôture des votes.'
};
export function explain(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? '';
  if (MESSAGES[m]) return MESSAGES[m];
  if (e?.code === '23505') return 'Cette valeur existe déjà (code, nom ou adresse).';
  if (e?.code === '23503') return "Impossible : d'autres données en dépendent. Masquez cet élément à la place.";
  if (e?.code === '42501') return MESSAGES.ACCES_REFUSE;
  if (/fetch/i.test(m)) return 'La connexion a échoué. Réessayez.';
  return `L'enregistrement a échoué. ${m}`;
}

export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'candidat';

/** Bamako est à l'heure UTC toute l'année : l'heure saisie est l'heure de Bamako. */
export const toInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : '');
export const fromInput = (v: string) => (v ? `${v}:00Z` : null);
