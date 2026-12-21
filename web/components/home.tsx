'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { byVotes, deadline, formatNumber, ordinal, rankOf } from '@/lib/format';
import { Odometer, Photo, Pseudo, Score, VoteButton } from './bits';
import { useLive } from './live';

export function Clock() {
  const { edition, phase } = useLive();
  const target = Date.parse((phase === 'soon' ? edition.opensAt : edition.closesAt) ?? '');
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (phase === 'closed') return <div className="clock"><p className="clock__label">Les votes sont clos. Merci à tous les votants.</p></div>;
  const s = now && target ? Math.max(0, (target - now) / 1000) : 0;
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const parts = [['jours', s / 86400], ['heures', (s / 3600) % 24], ['min', (s / 60) % 60], ['s', s % 60]] as const;
  return (
    <div className="clock" role="timer" aria-label={phase === 'soon' ? "Temps restant avant l'ouverture" : 'Temps restant pour voter'}>
      <p className="clock__label">{phase === 'soon' ? 'Ouverture des votes le' : 'Fin des votes le'} {deadline(phase === 'soon' ? edition.opensAt : edition.closesAt)}</p>
      <div className="clock__digits">
        {parts.map(([label, n]) => <div key={label}><strong><Odometer value={pad(n)} /></strong><span>{label}</span></div>)}
      </div>
    </div>
  );
}

export function Stories() {
  const { nominees, edition } = useLive();
  // La sélection reste fixe pendant la visite ; seuls les chiffres bougent
  const [ids] = useState(() => [...nominees].sort(byVotes).slice(0, 4).map((n) => n.id));
  const [{ index, from }, setAt] = useState({ index: 0, from: -1 });
  const [paused, setPaused] = useState(false);
  const [off, setOff] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const press = useRef({ x: 0, t: 0, handled: false });
  const show = (step: number) => setAt((s) => ({ index: (s.index + step + ids.length) % ids.length, from: s.index }));

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setOff(!e.isIntersecting), { threshold: 0.3 });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);

  const top = ids.map((id) => nominees.find((n) => n.id === id)!).filter(Boolean);
  const nav = (step: number) => () => {
    if (!press.current.handled) show(step);
    press.current.handled = false;
  };
  return (
    <div ref={root} className={`stories ${paused ? 'is-paused' : ''} ${off ? 'is-offscreen' : ''}`} role="group" aria-roledescription="carrousel" aria-label="Candidats en tête"
      onAnimationEnd={(e) => e.animationName === 'storyBar' && show(1)}
      onPointerDown={(e) => { press.current = { x: e.clientX, t: Date.now(), handled: false }; setPaused(true); }}
      onPointerUp={(e) => {
        setPaused(false);
        const dx = e.clientX - press.current.x;
        if (Math.abs(dx) > 40) { press.current.handled = true; show(dx < 0 ? 1 : -1); }
        else if (Date.now() - press.current.t > 350) press.current.handled = true;
      }}
      onPointerCancel={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
      <div className="stories__bars" aria-hidden="true">
        {top.map((n, i) => <span key={i === index ? `${n.id}-on` : n.id} className={i < index ? 'is-done' : i === index ? 'is-running' : ''}><i /></span>)}
      </div>
      {top.map((n, i) => (
        <article key={n.id} className={`story ${i === index ? 'is-active' : ''} ${i === from && from !== index ? 'is-leaving' : ''}`} inert={i !== index}>
          <Photo n={n} sizes="(max-width: 979px) 94vw, 440px" eager className="story__photo" />
          <div className="story__info">
            <p className="story__rank">{edition.showResults && n.votes > 0 ? `${ordinal(rankOf(nominees, n))} du classement général` : 'En lice'}</p>
            <h2 className="story__name">{n.name}</h2><Pseudo n={n} />
            <p className="story__meta">{[n.specialty, n.school].filter(Boolean).join(', ')}</p>
            <div className="story__foot">
              {edition.showResults ? <p className="story__score"><Score n={n} /> voix</p> : <span />}
              <VoteButton n={n} />
            </div>
          </div>
        </article>
      ))}
      <button type="button" className="stories__nav stories__nav--prev" aria-label="Candidat précédent" onClick={nav(-1)} />
      <button type="button" className="stories__nav stories__nav--next" aria-label="Candidat suivant" onClick={nav(1)} />
    </div>
  );
}

export function Ticker() {
  const { nominees, edition } = useLive();
  const [order] = useState(() => [...nominees].sort(byVotes).map((n) => n.id));
  if (!edition.showResults) return null;
  const items = order.map((id) => nominees.find((n) => n.id === id)!).map((n) => (
    <span className="ticker__item" key={n.id}><Photo n={n} sizes="28px" eager /><span>{n.name}</span><Score n={n} gain={false} /></span>
  ));
  return (
    <div className="ticker" aria-hidden="true">
      <span className="ticker__live">En direct</span>
      <div className="ticker__track"><div>{items}</div><div>{items}</div></div>
    </div>
  );
}

export function Leaders() {
  const { categories, nominees, edition, total } = useLive();
  const schools = new Set(nominees.map((n) => n.school).filter(Boolean)).size;
  return (
    <section className="section">
      <div className="container">
        <div className="heading">
          <h2>{edition.showResults ? 'En tête par discipline' : 'Les disciplines'}</h2>
          <p>
            {edition.showResults && <><strong><Odometer value={formatNumber(total)} /></strong> voix pour </>}
            {nominees.length} candidats de {schools} établissements.
          </p>
        </div>
        <div className="leaders">
          {categories.map((c) => {
            const [first, second] = nominees.filter((n) => n.category === c.slug).sort(byVotes);
            const lead = edition.showResults && first.votes > 0;
            return (
              <Link className="leader" href={`/candidats?discipline=${c.slug}`} key={c.slug}>
                <Photo n={first} sizes="64px" className="leader__photo" />
                <span className="leader__text"><span className="leader__cat">{c.name}</span><strong className="leader__name">{lead ? first.name : 'À départager'}</strong>{lead && <Pseudo n={first} />}</span>
                {lead && (
                  <span className="leader__score"><Score n={first} /><span>{second ? `${formatNumber(first.votes - second.votes)} voix d'avance` : 'Seul en lice'}</span></span>
                )}
              </Link>
            );
          })}
          <Link className="leader leader--all" href="/candidats"><strong>Voir les {nominees.length} candidats</strong></Link>
        </div>
      </div>
    </section>
  );
}
