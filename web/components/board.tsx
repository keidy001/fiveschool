'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { byVotes, formatNumber, ordinal } from '@/lib/format';
import { Chips, Odometer, Photo, Pseudo, Score, useFlip, VoteButton } from './bits';
import { useLive } from './live';

export function Board() {
  const { nominees, categories, edition, total, gains } = useLive();
  const [cat, setCat] = useState('all');
  const box = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const ranked = nominees.filter((n) => cat === 'all' || n.category === cat).sort(byVotes);
  const order = `${cat}:${ranked.map((n) => n.id).join()}`;
  useFlip(box, order);

  // La ligne dorée descend avec le défilement et allume les rangs dépassés
  useEffect(() => {
    let queued = 0;
    const update = () => {
      queued = 0;
      if (!fill.current || !list.current) return;
      const trigger = innerHeight * 0.62;
      const line = fill.current.parentElement!.getBoundingClientRect();
      const progress = line.height ? Math.min(1, Math.max(0, (trigger - line.top) / line.height)) : 0;
      fill.current.style.transform = `scaleY(${progress})`;
      list.current.querySelectorAll('.tl__node').forEach((node) => {
        const r = node.getBoundingClientRect();
        node.classList.toggle('is-passed', progress === 1 || r.top + r.height / 2 <= trigger);
      });
    };
    const queue = () => { queued ||= requestAnimationFrame(update); };
    update();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(queued);
      removeEventListener('scroll', queue);
      removeEventListener('resize', queue);
    };
  }, [order]);

  // Un éclat doré signale la carte qui vient de recevoir des voix
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    Object.keys(gains).forEach((id) => box.current?.querySelectorAll(`[data-glow="${id}"]`).forEach((el) => el.animate(
      [{ boxShadow: 'inset 0 0 0 100vmax rgba(233, 190, 66, 0.24)' }, { boxShadow: 'inset 0 0 0 100vmax rgba(233, 190, 66, 0)' }],
      { duration: 1300, easing: 'ease-out' })));
  }, [gains]);

  const top = ranked.slice(0, 3);
  const steps = top.length === 3 ? [top[1], top[0], top[2]] : top;
  const empty = !ranked.some((n) => n.votes > 0);
  const head = (
    <section className="page-top">
      <div className="container">
        <h1>{edition.showResults ? 'Classement en direct' : 'Classement'}</h1>
        {edition.showResults && <p className="live-line"><span className="live-dot" aria-hidden="true" /><strong><Odometer value={formatNumber(total)} /></strong> voix comptées</p>}
      </div>
    </section>
  );
  if (!edition.showResults) {
    return (
      <>{head}<section className="section section--list"><div className="container"><div className="empty-state">
        <p>Les résultats sont gardés secrets pour le moment. L&apos;organisation les dévoilera.</p>
        <Link href="/candidats" className="btn btn--gold">Voir les candidats</Link>
      </div></div></section></>
    );
  }
  return (
    <>
      {head}
      <div className="chips-bar"><div className="container"><Chips active={cat} onChange={setCat} /></div></div>
      <section className="section section--list">
        {empty ? (
          <div className="container"><div className="empty-state"><p>Aucune voix pour l&apos;instant. Le classement se remplira dès les premiers votes.</p><Link href="/candidats" className="btn btn--gold">Choisir un candidat</Link></div></div>
        ) : (
          <div className="container board" ref={box}>
            <div className="podium" data-places={top.length} key={cat}>
              {steps.map((n) => {
                const rank = top.indexOf(n) + 1;
                return (
                  <div className={`pod pod--${rank}`} key={rank}>
                    <Link className="pod__who" data-key={n.id} key={n.id} href={`/candidats/${n.slug}`}>
                      <Photo n={n} sizes="160px" eager className="pod__photo" /><strong className="pod__name">{n.name}</strong><Pseudo n={n} />
                    </Link>
                    <div className="pod__step" data-glow={n.id}>
                      <span className="pod__rank">{rank}</span>
                      <span className="pod__votes"><Score n={n} /> voix</span>
                      <VoteButton n={n} className={`btn btn--sm ${rank === 1 ? 'btn--dark' : 'btn--outline'}`} />
                    </div>
                  </div>
                );
              })}
            </div>
            {ranked.length > 1 && (
              <section className="tl" aria-labelledby="tlTitle">
                <h2 className="tl__title" id="tlTitle">Du 1<sup>er</sup> au dernier</h2>
                <div className="tl__track">
                  <span className="tl__line" aria-hidden="true"><span id="tlFill" ref={fill} /></span>
                  <ol className="tl__list" ref={list}>
                    {ranked.map((n, i) => (
                      <li className="tl__item" data-key={`t${n.id}`} key={n.id}>
                        <span className="tl__node">{ordinal(i + 1)}</span>
                        <article className="tl__card" data-glow={n.id}>
                          <Link className="tl__who" href={`/candidats/${n.slug}`}>
                            <Photo n={n} sizes="64px" className="tl__photo" />
                            <span className="tl__text"><strong>{n.name}</strong><Pseudo n={n} /><span>{categories.find((c) => c.slug === n.category)?.name}</span><span>{n.school}</span></span>
                          </Link>
                          <p className="tl__score"><Score n={n} /> voix <span className="tl__gap">
                            {i ? (ranked[i - 1].votes === n.votes ? 'à égalité' : `à ${formatNumber(ranked[i - 1].votes - n.votes)} du ${ordinal(i)}`) : `${formatNumber(n.votes - ranked[1].votes)} d'avance`}
                          </span></p>
                          <VoteButton n={n} className="btn btn--outline btn--sm tl__vote" />
                          <span className="tl__bar" aria-hidden="true"><span style={{ transform: `scaleX(${n.votes / ranked[0].votes})` }} /></span>
                        </article>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            )}
          </div>
        )}
      </section>
    </>
  );
}
