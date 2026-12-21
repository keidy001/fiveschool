'use client';
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { formatNumber } from '@/lib/format';
import type { Nominee } from '@/lib/types';
import { useLive } from './live';

const DIGITS = [...'0123456789'].map((d) => <i key={d}>{d}</i>);

/** Compteur à rouleaux : chaque chiffre glisse vers sa nouvelle valeur. */
export function Odometer({ value }: { value: string }) {
  return (
    <>
      <span className="sr-only">{value}</span>
      <span className="odo" aria-hidden="true" key={value.length}>
        {[...value].map((c, i) =>
          /\d/.test(c) ? (
            <span className="odo__digit" key={i}>
              <span className="odo__col" style={{ '--d': c } as CSSProperties}>{DIGITS}</span>
            </span>
          ) : (
            <span className="odo__sep" key={i}>{'\u00a0'}</span>
          )
        )}
      </span>
    </>
  );
}

export function Score({ n, gain = true }: { n: Nominee; gain?: boolean }) {
  const { gains } = useLive();
  const g = gain ? gains[n.id] : undefined;
  return (
    <strong data-count={n.id}>
      <Odometer value={formatNumber(n.votes)} />
      {g && <span className="gain" aria-hidden="true" key={g.key}>+{formatNumber(g.qty)}</span>}
    </strong>
  );
}

const EMPTY = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 1 1%22/%3E';
/** Chaque photo existe en 480 et 960 px, créées à l'envoi. */
export function Photo({ n, sizes = '50vw', eager = false, className }: { n: Nominee; sizes?: string; eager?: boolean; className?: string }) {
  const big = n.image?.endsWith('-960.webp') ? n.image.replace(/^assets\//, '/assets/') : null;
  const small = big?.replace(/-960\.webp$/, '-480.webp');
  return (
    <img
      className={className} src={small ?? n.image ?? EMPTY} srcSet={big ? `${small} 480w, ${big} 960w` : undefined}
      sizes={big ? sizes : undefined} width={480} height={480} alt={n.name.replace(/"/g, '')} draggable={false}
      loading={eager ? undefined : 'lazy'}
    />
  );
}

/** Pseudo sous le nom ; rien si le candidat n'en a pas. */
export function Pseudo({ n }: { n: Nominee }) {
  return n.nickname ? <span className="pseudo">« {n.nickname} »</span> : null;
}

export function VoteButton({ n, className = 'btn btn--gold', children = 'Voter' }: { n: Nominee; className?: string; children?: React.ReactNode }) {
  const { openVote, phase } = useLive();
  return (
    <button type="button" className={className} disabled={phase !== 'open'} onClick={() => openVote(n.id)}
      aria-label={typeof children === 'string' && children !== 'Voter' ? undefined : `Voter pour ${n.name}`}>
      {phase === 'open' ? children : phase === 'soon' ? 'Bientôt' : 'Votes clos'}
    </button>
  );
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Les éléments [data-key] glissent de leur ancienne à leur nouvelle place. */
export function useFlip(ref: RefObject<HTMLElement | null>, order: string) {
  const places = useRef(new Map<string, { x: number; y: number }>());
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const o = box.getBoundingClientRect();
    const next = new Map<string, { x: number; y: number }>();
    const quiet = reducedMotion() || !places.current.size;
    box.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
      const r = el.getBoundingClientRect();
      const now = { x: r.left - o.left, y: r.top - o.top };
      next.set(el.dataset.key!, now);
      if (quiet) return;
      const old = places.current.get(el.dataset.key!);
      if (!old) {
        el.animate([{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      } else if (Math.abs(old.x - now.x) > 1 || Math.abs(old.y - now.y) > 1) {
        el.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    });
    places.current = next;
  }, [ref, order]);
}

/** Onglets de discipline, avec un repère doré qui glisse vers l'onglet choisi. */
export function Chips({ active, onChange }: { active: string; onChange: (slug: string) => void }) {
  const { categories } = useLive();
  const ref = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    const place = () => {
      const box = ref.current;
      const chip = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
      const pill = box?.querySelector<HTMLElement>('.chips__pill');
      if (!box || !chip || !pill) return;
      pill.style.width = `${chip.offsetWidth}px`;
      pill.style.transform = `translateX(${chip.offsetLeft}px)`;
      box.scrollTo({ left: chip.offsetLeft - (box.clientWidth - chip.offsetWidth) / 2, behavior: moved.current && !reducedMotion() ? 'smooth' : 'auto' });
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [active]);
  return (
    <div className="chips" role="group" aria-label="Discipline" ref={ref}>
      <span className="chips__pill" aria-hidden="true" />
      {[{ slug: 'all', short: 'Tous' }, ...categories].map((c) => (
        <button type="button" className="chip" key={c.slug} aria-pressed={active === c.slug}
          onClick={() => {
            moved.current = true;
            ref.current?.classList.add('is-ready');
            onChange(c.slug);
          }}>
          {c.short}
        </button>
      ))}
    </div>
  );
}
