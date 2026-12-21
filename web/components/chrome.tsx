'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useLive } from './live';

const LINKS = [
  { href: '/', label: 'Accueil', short: 'Accueil', icon: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></> },
  { href: '/candidats', label: 'Candidats', short: 'Voter', icon: <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /> },
  { href: '/classement', label: 'Classement', short: 'Classement', icon: <path d="M18 20V10M12 20V4M6 20v-6" /> },
  { href: '/comment-voter', label: 'Comment voter', short: 'Guide', icon: <><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></> }
];
const isActive = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export function Brand({ sub }: { sub: string }) {
  return (
    <Link href="/" className="brand" aria-label="FIVE SCHOOL, accueil">
      <span className="brand__emblem" aria-hidden="true">
        <svg viewBox="0 0 36 36" fill="none">
          <path d="M18 3L21.5 11.5L30.5 12.2L23.6 18.1L25.7 27L18 22.2L10.3 27L12.4 18.1L5.5 12.2L14.5 11.5L18 3Z" stroke="#D4AF37" strokeWidth="2" fill="rgba(212,175,55,0.2)" />
          <path d="M12 31H24" stroke="#D4AF37" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="brand__text"><span className="brand__name">FIVE SCHOOL</span><span className="brand__sub">{sub}</span></span>
    </Link>
  );
}

export function ThemeButton() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(document.documentElement.dataset.theme === 'clair'), []);
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next = !light;
    const root = document.documentElement;
    const apply = () => {
      if (next) root.dataset.theme = 'clair';
      else delete root.dataset.theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#f6f6f4' : '#0a0a0c');
    };
    setLight(next);
    try {
      localStorage.setItem('fiveschool_theme', next ? 'clair' : 'sombre');
    } catch {}
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
    // Le nouveau thème s'ouvre en cercle depuis le bouton
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('is-theming');
    const t = document.startViewTransition(apply);
    t.ready.then(() => root.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
    )).catch(() => {});
    t.finished.finally(() => root.classList.remove('is-theming'));
  };
  return (
    <button type="button" className="btn btn--ghost btn--sm theme-btn" onClick={toggle} aria-label={light ? 'Passer au thème sombre' : 'Passer au thème clair'}>
      <svg className="theme-btn__sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      <svg className="theme-btn__moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" /></svg>
    </button>
  );
}

export function Header() {
  const path = usePathname();
  const { edition, orders } = useLive();
  const count = orders.filter((o) => o.voix_creditees).length;
  return (
    <header className="header">
      <div className="container header__inner">
        <Brand sub={`Talents scolaires, édition ${edition.number ?? ''}`} />
        <nav className="nav" aria-label="Navigation principale">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={`nav__link ${isActive(path, l.href) ? 'active' : ''}`} aria-current={isActive(path, l.href) ? 'page' : undefined}>{l.label}</Link>
          ))}
        </nav>
        <div className="header__actions">
          <ThemeButton />
          <Link href="/mes-votes" className="btn btn--ghost btn--sm" aria-label={`Mes votes${count ? `, ${count}` : ''}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
            <span className="acct-label">Mes votes</span>
            {count > 0 && <span className="badge-count">{count}</span>}
          </Link>
          <Link href="/candidats" className="btn btn--gold btn--sm hide-xs">Voter</Link>
        </div>
      </div>
    </header>
  );
}

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="mobile-tabbar" aria-label="Navigation mobile">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={`tabbar-item ${isActive(path, l.href) ? 'active' : ''}`} aria-current={isActive(path, l.href) ? 'page' : undefined}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{l.icon}</svg>
          <span>{l.short}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Footer() {
  const { edition: e } = useLive();
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Brand sub="Compétition des talents scolaires" />
          <p className="footer__desc">Le concours et le vote en ligne des talents scolaires du Mali : danse, rap, slam, chant, humour et arts.</p>
        </div>
        <div>
          <h4 className="footer__heading">Navigation</h4>
          <ul className="footer__links">{LINKS.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}</ul>
        </div>
        <div>
          <h4 className="footer__heading">Informations</h4>
          <ul className="footer__links">
            <li><Link href="/mes-votes">Mes votes</Link></li>
            <li><Link href="/comment-voter#faq">Questions fréquentes</Link></li>
            <li><Link href="/conditions">Conditions de vote</Link></li>
            <li><Link href="/confidentialite">Confidentialité</Link></li>
          </ul>
        </div>
        {(e.contactAddress || e.contactEmail || e.contactPhone) && (
          <div>
            <h4 className="footer__heading">Contact</h4>
            <ul className="footer__links">
              {e.contactAddress && <li>{e.contactAddress}</li>}
              {e.contactEmail && <li><a href={`mailto:${e.contactEmail}`}>{e.contactEmail}</a></li>}
              {e.contactPhone && <li><a href={`tel:${e.contactPhone.replace(/\s/g, '')}`}>{e.contactPhone}</a></li>}
            </ul>
          </div>
        )}
      </div>
      <div className="container footer__bottom"><p>© {e.number} FIVE SCHOOL. Tous droits réservés.</p></div>
    </footer>
  );
}
