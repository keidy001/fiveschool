'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { byVotes, formatNumber, ordinal, rankOf } from '@/lib/format';
import type { Nominee } from '@/lib/types';
import { Photo, Pseudo, Score, VoteButton } from './bits';
import { useLive } from './live';

function Versus({ me, rival, rank, rivalRank }: { me: Nominee; rival: Nominee; rank: number; rivalRank: number }) {
  const ahead = rivalRank < rank;
  const diff = Math.abs(rival.votes - me.votes);
  const sum = me.votes + rival.votes;
  const left = sum ? Math.round((me.votes / sum) * 100) : 50;
  const fighter = (n: Nominee, r: number) => (
    <>
      <span className="vs-fighter__avatar-wrap"><Photo n={n} sizes="64px" className="vs-fighter__avatar" /><span className="vs-fighter__rank">{ordinal(r)}</span></span>
      <span className="vs-fighter__name">{n.name}</span><Pseudo n={n} /><span className="vs-fighter__votes">{formatNumber(n.votes)} voix</span>
    </>
  );
  return (
    <div className="vs-card">
      <div className="vs-card__head"><span>{ahead ? 'Juste devant' : 'Juste derrière'}</span><span>{left} % / {100 - left} %</span></div>
      <div className="vs-matchup">
        <div className="vs-fighter vs-fighter--self">{fighter(me, rank)}</div>
        <div className="vs-center"><span className="vs-badge">VS</span><span className={`vs-diff ${ahead ? 'vs-diff--behind' : 'vs-diff--ahead'}`}>{ahead ? '-' : '+'}{formatNumber(diff)} voix</span></div>
        <Link href={`/candidats/${rival.slug}`} className="vs-fighter">{fighter(rival, rivalRank)}</Link>
      </div>
      <div className="vs-bar" aria-hidden="true"><div className="vs-bar__left" style={{ width: `${left}%` }} /><div className="vs-bar__right" style={{ width: `${100 - left}%` }} /></div>
      <div className="vs-card__foot">
        <span>{ahead ? `Il manque ${formatNumber(diff + 1)} voix pour passer ${ordinal(rivalRank)}` : `${formatNumber(diff)} voix d'avance sur le ${ordinal(rivalRank)}`}</span>
        <VoteButton n={me} className="social-mini-btn" />
      </div>
    </div>
  );
}

export function Profile({ slug }: { slug: string }) {
  const { nominees, categories, edition } = useLive();
  const [scope, setScope] = useState<'all' | 'cat'>('all');
  const [passed, setPassed] = useState(false);
  const [copied, setCopied] = useState('');
  const button = useRef<HTMLDivElement>(null);
  const n = nominees.find((x) => x.slug === slug);

  useEffect(() => {
    if (!button.current) return;
    const io = new IntersectionObserver(([e]) => setPassed(!e.isIntersecting));
    io.observe(button.current);
    return () => io.disconnect();
  }, [slug]);
  if (!n) return null;

  const cat = categories.find((c) => c.slug === n.category)!;
  const peers = nominees.filter((x) => x.category === n.category);
  const pool = (scope === 'all' ? nominees : peers).slice().sort(byVotes);
  const at = pool.findIndex((x) => x.id === n.id);
  const ranked = edition.showResults && n.votes > 0;
  const others = nominees.filter((x) => x.id !== n.id).sort((a, b) => Number(b.category === n.category) - Number(a.category === n.category) || byVotes(a, b)).slice(0, 4);
  const facts = [['Établissement', n.school], ['Classe', n.grade], ['Spécialité', n.specialty], ['Code de vote', n.code]].filter(([, v]) => v);

  const share = async () => {
    const data = { title: 'FIVE SCHOOL', text: `Votez pour ${n.name}${n.nickname && `, « ${n.nickname} »`} (code ${n.code}) à FIVE SCHOOL`, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(`${data.text} ${data.url}`);
        setCopied('Lien copié');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setCopied("Copiez l'adresse de la page pour la partager.");
    }
  };

  return (
    <section className="profile">
      <div className="container">
        <nav className="breadcrumb" aria-label="Fil d'Ariane"><Link href="/candidats">Candidats</Link> <span>/</span> <span>{n.name}</span></nav>
        <div className="prof">
          <div className="prof__photo"><Photo n={n} sizes="(max-width: 979px) 100vw, 420px" eager /></div>
          <div className="prof__info">
            {n.winner && <p className="laureat">Lauréat</p>}
            <p className="prof__cat">{cat.name}</p>
            <h1 className="prof__name">{n.name}</h1><Pseudo n={n} />
            <p className="prof__school">{[n.school, n.grade].filter(Boolean).join(', ')}</p>
            {edition.showResults && (
              <dl className="prof__stats">
                <div><dt>Voix</dt><dd><Score n={n} /></dd></div>
                <div><dt>Général</dt><dd>{ranked ? ordinal(rankOf(nominees, n)) : '–'}</dd></div>
                <div><dt>Discipline</dt><dd>{ranked ? ordinal(rankOf(peers, n)) : '–'}</dd></div>
              </dl>
            )}
            <div className="prof__actions" ref={button}>
              <VoteButton n={n} className="btn btn--gold btn--lg">{`Voter pour ${n.name.split(' & ').map((p) => p.split(' ')[0]).join(' & ')}`}</VoteButton>
              <button type="button" className="btn btn--outline btn--lg" onClick={share}>Partager</button>
            </div>
            <p role="status">{copied}</p>
          </div>
        </div>
        <div className="profile-grid">
          <div className="profile-main">
            <article className="profile-card">
              <h2 className="profile-card__title">Présentation</h2>
              <p className="profile-bio-text">{n.bio || `${[n.name, n.school].filter(Boolean).join(', ')}, en lice dans la catégorie ${cat.name}.`}</p>
              <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </article>
            <article className="profile-card">
              <h2 className="profile-card__title">Autres candidats</h2>
              <div className="related-nominees">
                {others.map((o) => (
                  <Link href={`/candidats/${o.slug}`} className="related-card" key={o.id}><Photo n={o} sizes="56px" /><div><strong>{o.name}</strong><Pseudo n={o} /><span>{categories.find((c) => c.slug === o.category)?.name}</span></div></Link>
                ))}
              </div>
            </article>
          </div>
          {edition.showResults && (
            <aside className="social-card">
              <div className="social-card__head"><h2 className="profile-card__title">Ses rivaux directs</h2>{ranked && <span className="badge-gold">{ordinal(at + 1)} sur {pool.length}</span>}</div>
              <div className="social-tabs">
                <button type="button" className={`social-tab ${scope === 'all' ? 'active' : ''}`} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Général</button>
                <button type="button" className={`social-tab ${scope === 'cat' ? 'active' : ''}`} aria-pressed={scope === 'cat'} onClick={() => setScope('cat')}>Sa discipline</button>
              </div>
              <div className="rivals-ladder">
                {at > 0 ? <Versus me={n} rival={pool[at - 1]} rank={at + 1} rivalRank={at} /> : <div className="rival-slot rival-slot--empty"><strong style={{ color: 'var(--gold-1)' }}>En tête du classement</strong><br />Aucun candidat devant {n.name}.</div>}
                {at < pool.length - 1 ? <Versus me={n} rival={pool[at + 1]} rank={at + 1} rivalRank={at + 2} /> : <div className="rival-slot rival-slot--empty">Dernier pour l&apos;instant : vos voix peuvent le faire remonter.</div>}
              </div>
            </aside>
          )}
        </div>
      </div>
      <div className={`votebar ${passed ? 'is-visible' : ''}`} inert={!passed}>
        <Photo n={n} sizes="44px" eager />
        <span className="votebar__text"><strong>{n.name}</strong>{edition.showResults && <span><b><Score n={n} gain={false} /></b> voix</span>}</span>
        <VoteButton n={n} />
      </div>
    </section>
  );
}
