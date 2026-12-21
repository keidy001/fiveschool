'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { byVotes, ordinal, plural, rankOf } from '@/lib/format';
import type { Nominee } from '@/lib/types';
import { Chips, Photo, Pseudo, Score, useFlip, VoteButton } from './bits';
import { useLive } from './live';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function Candidates() {
  const { nominees, categories, edition } = useLive();
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('code');
  // L'ordre par voix est figé au moment du tri : les cartes ne fuient pas sous le doigt
  const [ranking, setRanking] = useState<string[]>([]);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get('discipline');
    if (categories.some((c) => c.slug === wanted)) setCat(wanted!);
  }, [categories]);

  const sortBy = (value: string) => {
    if (value === 'votes') setRanking([...nominees].sort(byVotes).map((n) => n.id));
    setSort(value);
  };
  const sorters: Record<string, (a: Nominee, b: Nominee) => number> = {
    votes: (a, b) => ranking.indexOf(a.id) - ranking.indexOf(b.id),
    name: (a, b) => a.name.localeCompare(b.name),
    code: (a, b) => a.code.localeCompare(b.code)
  };
  const q = plain(query.trim());
  const label = (n: Nominee) => categories.find((c) => c.slug === n.category)!;
  const list = nominees
    .filter((n) => (cat === 'all' || n.category === cat) && (!q || plain(`${n.name} ${n.nickname} ${n.code} ${n.school} ${n.grade} ${n.specialty} ${label(n).name}`).includes(q)))
    .sort(sorters[sort]);
  useFlip(grid, list.map((n) => n.id).join());

  return (
    <>
      <section className="page-top">
        <div className="container">
          <h1>Candidats</h1>
          <div className="tools">
            <div className="search-box">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
              <input type="search" placeholder="Nom, pseudo, lycée ou code" aria-label="Rechercher un candidat" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <select className="select-input" aria-label="Trier les candidats" value={sort} onChange={(e) => sortBy(e.target.value)}>
              <option value="code">Code</option>
              {edition.showResults && <option value="votes">Plus votés</option>}
              <option value="name">Nom, A à Z</option>
            </select>
          </div>
        </div>
      </section>
      <div className="chips-bar"><div className="container"><Chips active={cat} onChange={setCat} /></div></div>
      <section className="section section--list">
        <div className="container">
          <p className="result-count" aria-live="polite">{plural(list.length, 'candidat')}</p>
          <div className="cands" ref={grid}>
            {list.map((n) => {
              const rank = rankOf(nominees.filter((x) => x.category === n.category), n);
              return (
                <article className="cand" data-key={n.id} key={n.id}>
                  <Link href={`/candidats/${n.slug}`} className="cand__photo">
                    <Photo n={n} sizes="(max-width: 640px) 50vw, 300px" />
                    {n.winner ? <span className="cand__rank is-winner">Lauréat</span>
                      : edition.showResults && n.votes > 0 && <span className={`cand__rank ${rank === 1 ? 'is-first' : ''}`}>{ordinal(rank)} en {label(n).short}</span>}
                  </Link>
                  <div className="cand__body">
                    <h3 className="cand__name"><Link href={`/candidats/${n.slug}`}>{n.name}</Link></h3><Pseudo n={n} />
                    <p className="cand__meta"><span>{n.school}</span><span>{n.specialty}</span></p>
                    {edition.showResults && <p className="cand__score"><Score n={n} /> voix</p>}
                    <VoteButton n={n} className="btn btn--gold cand__vote" />
                  </div>
                </article>
              );
            })}
          </div>
          {!list.length && (
            <div className="empty-state">
              <p>Aucun candidat ne correspond. Essayez un autre nom ou une autre discipline.</p>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => { setQuery(''); setCat('all'); }}>Afficher tous les candidats</button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
