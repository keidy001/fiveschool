import 'server-only';
import { cache } from 'react';
import { EDITION, SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Catalogue, Category, Nominee } from './types';

/** Lecture publique, gardée 30 s : un pic de visites ne touche presque pas la base. */
async function read<T>(path: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(10_000)
  });
  if (!res.ok) throw new Error(`Supabase ${res.status} sur ${path.split('?')[0]}`);
  return res.json();
}

const SHORT: Record<string, string> = {
  danseur: 'Danse', rappeur: 'Rap', poesie: 'Slam', chant: 'Chant', humour: 'Humour', 'miss-mister': 'Miss & Mister', art: 'Arts', 'miss-play-boy': 'Miss Play Boy'
};

type Row = {
  id: string; code: string | null; share_slug: string; category_slug: string; category_name: string; category_order: number;
  name: string; nickname: string | null; school: string | null; grade: string | null; specialty: string | null; bio: string | null;
  image_url: string | null; total_votes: number | null; is_winner: boolean;
};
type PackRow = {
  votes: number | null; price: number | null; is_custom: boolean; unit_price: number | null;
  min_votes: number | null; max_votes: number | null; is_default: boolean; sort_order: number;
};

/** Null si l'édition n'est pas encore publiée. */
export const getCatalogue = cache(async (): Promise<Catalogue | null> => {
  const slug = encodeURIComponent(EDITION);
  const [editions, rows] = await Promise.all([
    read<any[]>(`editions?slug=eq.${slug}&select=*,vote_packs(*),sponsors(name,tier,website_url,sort_order)`),
    read<Row[]>(`nominee_cards?edition_slug=eq.${slug}&order=code`)
  ]);
  const e = editions[0];
  if (!e) return null;

  const categories = new Map<string, Category & { order: number }>();
  for (const r of rows) {
    categories.set(r.category_slug, {
      slug: r.category_slug, name: r.category_name, short: SHORT[r.category_slug] ?? r.category_name, order: r.category_order
    });
  }
  const nominees: Nominee[] = rows.map((r) => ({
    id: r.id, code: r.code ?? '', slug: r.share_slug, name: r.name, nickname: r.nickname ?? '', category: r.category_slug,
    school: r.school ?? '', grade: r.grade ?? '', specialty: r.specialty ?? '', bio: r.bio ?? '',
    image: r.image_url, votes: r.total_votes ?? 0, winner: r.is_winner
  }));

  const packs = (e.vote_packs as PackRow[]).sort((a, b) => a.sort_order - b.sort_order);
  const fixed = packs.filter((p) => !p.is_custom).map((p) => ({ votes: p.votes!, price: p.price! }));
  const custom = packs.find((p) => p.is_custom);

  return {
    edition: {
      id: e.id, slug: e.slug, name: e.name, number: e.number, tagline: e.tagline, status: e.status,
      opensAt: e.voting_opens_at, closesAt: e.voting_closes_at,
      showResults: e.show_results && e.results_mode !== 'hidden',
      contactEmail: e.contact_email, contactPhone: e.contact_phone, contactAddress: e.contact_address
    },
    categories: [...categories.values()].sort((a, b) => a.order - b.order).map(({ order, ...c }) => c),
    nominees,
    pricing: {
      packs: fixed, unitPrice: custom?.unit_price ?? null, min: custom?.min_votes ?? 1, max: custom?.max_votes ?? 5000,
      preferred: packs.find((p) => p.is_default)?.votes ?? fixed[0]?.votes ?? custom?.min_votes ?? 1
    },
    sponsors: e.sponsors
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((s: any) => ({ name: s.name, tier: s.tier, url: /^https:\/\//.test(s.website_url ?? '') ? s.website_url : null })),
    readAt: Date.now()
  };
});

export async function getLegal(kind: 'cgv' | 'privacy') {
  const docs = await read<{ content_md: string; version: number; published_at: string }[]>(
    `legal_documents?kind=eq.${kind}&published_at=not.is.null&order=version.desc&limit=1`
  );
  return docs[0] ?? null;
}
