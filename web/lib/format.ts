import type { Edition, Nominee, Pricing } from './types';

export const formatNumber = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const fcfa = (n: number) => `${formatNumber(n)} FCFA`;
export const ordinal = (rank: number) => (rank === 1 ? '1er' : `${rank}e`);
export const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n > 1 ? 's' : ''}`;

/** À égalité, le code départage : l'ordre ne saute pas d'un affichage à l'autre. */
export const byVotes = (a: Nominee, b: Nominee) => b.votes - a.votes || a.code.localeCompare(b.code);
export const rankOf = (list: Nominee[], n: Nominee) => [...list].sort(byVotes).findIndex((x) => x.id === n.id) + 1;

const TZ = 'Africa/Bamako';
export function deadline(iso: string | null) {
  if (!iso) return 'une date à venir';
  const d = new Date(iso);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
  const hour = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).replace(':', 'h');
  return `${day} à ${hour}`;
}
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });

export type VotePhase = 'open' | 'soon' | 'closed';
export function votePhase(e: Edition, now: number): VotePhase {
  if (e.status === 'published') return 'soon';
  if (e.status !== 'voting_open') return 'closed';
  if (e.opensAt && now < Date.parse(e.opensAt)) return 'soon';
  if (e.closesAt && now >= Date.parse(e.closesAt)) return 'closed';
  return 'open';
}

/** Affichage seulement : le serveur recalcule toujours le prix. */
export function priceOf(p: Pricing, votes: number) {
  return p.packs.find((x) => x.votes === votes)?.price ?? (p.unitPrice ? votes * p.unitPrice : null);
}

export const METHODS: Record<string, { label: string; dot: string }> = {
  orange_money: { label: 'Orange Money', dot: 'orange' },
  moov_money: { label: 'Moov Money', dot: 'moov' },
  wave: { label: 'Wave', dot: 'wave' },
  sama_money: { label: 'Sama Money', dot: 'mtn' },
  card: { label: 'Carte bancaire', dot: 'card' }
};
export const methodLabel = (m: string | null) => (m && METHODS[m]?.label) || m || 'Inconnu';
