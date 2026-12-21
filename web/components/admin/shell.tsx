'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ThemeButton } from '@/components/chrome';
import { refreshSite, ROLES, sb, type Role } from '@/lib/admin';
import { EDITION } from '@/lib/config';

export type Me = { id: string; user_id: string; email: string; full_name: string | null; role: Role };
type Question = { title: string; body?: string; action: string; bad?: boolean };
type Admin = {
  me: Me; edition: any; reloadEdition: () => Promise<void>; say: (text: string, bad?: boolean) => void;
  /** Demande confirmation ; vrai si la personne accepte. */
  ask: (q: Question) => Promise<boolean>;
  /** Paiements à vérifier, aussi affichés dans le menu. */
  reviews: number; reloadReviews: () => Promise<void>;
};
const Context = createContext<Admin | null>(null);
export const useAdmin = () => useContext(Context)!;

const icon = (d: React.ReactNode) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const NAV: { href: string; label: string; group: string; icon: React.ReactNode; roles: Role[] }[] = [
  { href: '/admin', label: 'Tableau de bord', group: 'Suivi', icon: icon(<path d="M4 20V11M10 20V4M16 20v-7M21 20H3" />), roles: ['super_admin', 'admin', 'finance'] },
  { href: '/admin/paiements', label: 'Paiements', group: 'Suivi', icon: icon(<><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10.5h18M7 15h3" /></>), roles: ['super_admin', 'admin', 'finance'] },
  { href: '/admin/candidats', label: 'Candidats', group: 'Concours', icon: icon(<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />), roles: ['super_admin', 'admin', 'content'] },
  { href: '/admin/etablissements', label: 'Établissements', group: 'Concours', icon: icon(<path d="M3 20h18M5 20V9.5l7-5 7 5V20M10 20v-5h4v5M9 11h.01M15 11h.01" />), roles: ['super_admin', 'admin', 'content'] },
  { href: '/admin/contenu', label: 'Disciplines et partenaires', group: 'Concours', icon: icon(<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />), roles: ['super_admin', 'admin', 'content'] },
  { href: '/admin/reglages', label: 'Réglages', group: 'Organisation', icon: icon(<path d="M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5" />), roles: ['super_admin', 'admin'] },
  { href: '/admin/equipe', label: 'Équipe', group: 'Organisation', icon: icon(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6a6.5 6.5 0 0 1 3 5.4" /></>), roles: ['super_admin', 'admin'] },
  { href: '/admin/journal', label: 'Journal', group: 'Organisation', icon: icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>), roles: ['super_admin', 'admin'] }
];
const PAY = NAV[1];

export function AdminBrand() {
  return (
    <>
      <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 3L21.5 11.5L30.5 12.2L23.6 18.1L25.7 27L18 22.2L10.3 27L12.4 18.1L5.5 12.2L14.5 11.5L18 3ZM12 32H24" /></svg>
      <span><strong>FIVE SCHOOL</strong><small>Administration</small></span>
    </>
  );
}
export const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

function AskDialog({ q, onDone }: { q: Question; onDone: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const answer = (ok: boolean) => {
    ref.current?.close(); // rend le focus au bouton d'origine
    onDone(ok);
  };
  return (
    <dialog ref={ref} className="adm-ask" aria-labelledby="adm-ask-t" onCancel={(e) => { e.preventDefault(); answer(false); }}>
      <div>
        <h2 id="adm-ask-t">{q.title}</h2>
        {q.body && <p>{q.body}</p>}
        <div className="adm-actions"><button type="button" className="adm-btn" onClick={() => answer(false)}>Annuler</button><button type="button" className={`adm-btn ${q.bad ? 'adm-btn--danger' : 'adm-btn--main'}`} onClick={() => answer(true)}>{q.action}</button></div>
      </div>
    </dialog>
  );
}

function Login() {
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const password = String(new FormData(e.currentTarget).get('password'));
    const { error: bad } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    if (bad) setError(bad.status === 400 ? 'Adresse ou mot de passe incorrect.' : bad.status === 429 ? 'Trop d\u2019essais. Attendez quelques minutes.' : 'La connexion a échoué. Réessayez.');
    setBusy(false);
  };
  const forgot = async () => {
    if (!email.trim()) return setError('Écrivez d\u2019abord votre adresse e-mail.');
    setError('');
    await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/admin/mot-de-passe` });
    setInfo('Si cette adresse a un compte, un lien vient de lui être envoyé.');
  };
  return (
    <main className="adm-login">
      <span className="adm-logo"><AdminBrand /></span>
      <form className="adm-card" onSubmit={submit}>
        <div><h1>Connexion</h1><p className="adm-muted">Réservé à l&apos;équipe du concours.</p></div>
        <label>Adresse e-mail<input name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        {info && <p className="notice" role="status">{info}</p>}
        <button className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <button type="button" className="adm-link" onClick={forgot}>Mot de passe oublié</button>
      </form>
    </main>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null | 'refused' | undefined>(undefined);
  const [edition, setEdition] = useState<any>(null);
  const [reviews, setReviews] = useState(0);
  const [menu, setMenu] = useState(false);
  const [question, setQuestion] = useState<(Question & { done: (ok: boolean) => void }) | null>(null);
  const ask = useCallback((q: Question) => new Promise<boolean>((done) => setQuestion({ ...q, done })), []);
  const [toast, setToast] = useState<{ text: string; bad: boolean; key: number } | null>(null);
  const say = useCallback((text: string, bad = false) => {
    setToast({ text, bad, key: Date.now() });
    if (!bad) refreshSite(); // une réussite annoncée est un changement enregistré
  }, []);

  const reloadEdition = useCallback(async () => {
    const { data } = await sb().from('editions').select('*').eq('slug', EDITION).maybeSingle();
    setEdition(data);
  }, []);
  useEffect(() => {
    let last: string | null | undefined;
    const { data } = sb().auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? null;
      if (id === last) return; // simple renouvellement du jeton
      last = id;
      if (!id) return setMe(null);
      // Hors du rappel : supabase-js y garde un verrou
      setTimeout(async () => {
        const { data: row, error } = await sb().from('admin_users').select('id,user_id,email,full_name,role').eq('user_id', id).eq('is_active', true).maybeSingle();
        if (error) say('La connexion a échoué. Rechargez la page.', true);
        if (row) await reloadEdition();
        setMe((row as Me) ?? 'refused');
      });
    });
    return () => data.subscription.unsubscribe();
  }, [reloadEdition, say]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const role = me && me !== 'refused' ? me.role : null;
  const allowed = NAV.filter((n) => role && n.roles.includes(role));
  const seesPayments = Boolean(role && PAY.roles.includes(role));
  const reloadReviews = useCallback(async () => {
    if (!edition?.id || !seesPayments) return;
    const { count, error } = await sb().from('orders').select('id', { count: 'exact', head: true }).eq('edition_id', edition.id).not('review_reason', 'is', null).is('reviewed_at', null);
    if (!error) setReviews(count ?? 0);
  }, [edition?.id, seesPayments]);
  useEffect(() => {
    setMenu(false);
    reloadReviews();
  }, [path, reloadReviews]);
  const page = NAV.find((n) => n.href === path);
  const denied = Boolean(role && page && !allowed.includes(page));
  useEffect(() => {
    if (denied) router.replace(allowed[0]?.href ?? '/');
  });

  if (path === '/admin/mot-de-passe') return <>{children}</>;
  if (me === undefined) return <main className="adm-login"><p role="status">Chargement…</p></main>;
  if (me === null) return <Login />;
  if (me === 'refused') {
    return (
      <main className="adm-login"><div className="adm-card"><h1>Accès refusé</h1><p>Ce compte ne fait pas partie de l&apos;équipe, ou il a été désactivé.</p>
        <button className="adm-btn" onClick={() => sb().auth.signOut()}>Changer de compte</button></div></main>
    );
  }
  return (
    <Context.Provider value={{ me, edition, reloadEdition, say, ask, reviews, reloadReviews }}>
      <div className="adm">
        <aside className={`adm-side ${menu ? 'is-open' : ''}`} onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
          <div className="adm-bar-top">
            <Link href={allowed[0].href} className="adm-logo"><AdminBrand /></Link>
            <button type="button" className="adm-btn adm-burger" aria-expanded={menu} aria-controls="adm-menu" onClick={() => setMenu(!menu)}>{menu ? 'Fermer' : 'Menu'}</button>
          </div>
          <div className="adm-menu" id="adm-menu">
            <nav aria-label="Administration">
              {[...new Set(allowed.map((n) => n.group))].map((g) => (
                <div key={g}><h2>{g}</h2><ul>
                  {allowed.filter((n) => n.group === g).map((n) => (
                    <li key={n.href}><Link href={n.href} aria-current={n.href === path ? 'page' : undefined} onClick={() => setMenu(false)}>{n.icon}{n.label}
                      {n === PAY && reviews > 0 && <span className="adm-count">{reviews}<span className="adm-sr"> à vérifier</span></span>}</Link></li>
                  ))}
                </ul></div>
              ))}
            </nav>
            <div className="adm-me">
              <div className="adm-me__who"><span className="adm-initials" aria-hidden="true">{initials(me.full_name || me.email)}</span><span><strong>{me.full_name || me.email}</strong><small>{ROLES[me.role].label}</small></span></div>
              <div className="adm-me__links"><ThemeButton /><a className="adm-link" href="/" target="_blank">Voir le site</a><button className="adm-link" onClick={() => sb().auth.signOut()}>Se déconnecter</button></div>
            </div>
          </div>
        </aside>
        <main className="adm-main">{denied ? null : edition ? children : <p className="notice notice--error">L&apos;édition « {EDITION} » n&apos;existe pas dans la base. Lancez le fichier de mise en service.</p>}</main>
      </div>
      {question && <AskDialog q={question} onDone={(ok) => { question.done(ok); setQuestion(null); }} />}
      <div className="adm-toast" role="status" aria-live="polite">{toast && <p key={toast.key} className={toast.bad ? 'is-bad' : ''}>{toast.text}</p>}</div>
    </Context.Provider>
  );
}
