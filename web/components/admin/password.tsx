'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/admin';
import { AdminBrand } from './shell';

export function NewPassword() {
  const router = useRouter();
  const [state, setState] = useState<'wait' | 'ready' | 'dead'>('wait');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setState(data.session ? 'ready' : 'dead'));
  }, []);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password'));
    if (password.length < 12) return setError('Il faut au moins 12 caractères.');
    if (password !== f.get('again')) return setError('Les deux mots de passe sont différents.');
    setBusy(true);
    const { error: bad } = await sb().auth.updateUser({ password });
    setBusy(false);
    if (bad) return setError(bad.code === 'same_password' ? 'Choisissez un mot de passe différent de l\u2019ancien.' : bad.code === 'weak_password' ? 'Ce mot de passe est trop simple. Mélangez lettres, chiffres et symboles.' : 'L\u2019enregistrement a échoué. Demandez un nouveau lien.');
    router.replace('/admin');
  };
  if (state === 'wait') return <main className="adm-login"><p role="status">Vérification du lien…</p></main>;
  if (state === 'dead') return <main className="adm-login"><span className="adm-logo"><AdminBrand /></span><div className="adm-card"><h1>Ce lien n&apos;est plus valable</h1><p>Demandez-en un autre depuis la page de connexion, avec « Mot de passe oublié ».</p><a className="adm-btn" href="/admin">Aller à la connexion</a></div></main>;
  return (
    <main className="adm-login">
      <span className="adm-logo"><AdminBrand /></span>
      <form className="adm-card" onSubmit={submit}>
        <h1>Choisissez votre mot de passe</h1>
        <label>Nouveau mot de passe<input name="password" type="password" autoComplete="new-password" minLength={12} required /><small>12 caractères au moins</small></label>
        <label>Répétez-le<input name="again" type="password" autoComplete="new-password" required /></label>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button className="adm-btn adm-btn--main" disabled={busy}>Enregistrer</button>
      </form>
    </main>
  );
}
