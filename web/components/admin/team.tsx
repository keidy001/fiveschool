'use client';
import { useCallback, useEffect, useState } from 'react';
import { callFunction } from '@/lib/api';
import { explain, ROLES, sb, type Role } from '@/lib/admin';
import { initials, type Me, useAdmin } from './shell';

type Member = Me & { is_active: boolean };
export function Team() {
  const { me, say, ask } = useAdmin();
  const [rows, setRows] = useState<Member[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const boss = me.role === 'super_admin';
  const load = useCallback(async () => {
    const { data, error: bad } = await sb().from('admin_users').select('id,user_id,email,full_name,role,is_active').order('created_at');
    if (bad) say(explain(bad), true);
    setRows((data as Member[]) ?? []);
  }, [say]);
  useEffect(() => void load(), [load]);

  const change = async (m: Member, values: Partial<Member>) => {
    if (values.is_active === false && !(await ask({ title: `Retirer l'accès de ${m.full_name || m.email} ?`, body: "Cette personne ne pourra plus ouvrir l'administration. Vous pourrez lui rendre l'accès ici.", action: "Retirer l'accès", bad: true }))) return;
    const { error: bad, data } = await sb().from('admin_users').update(values).eq('id', m.id).select('id');
    say(bad ? explain(bad) : data?.length ? 'Équipe mise à jour.' : 'Votre rôle ne permet pas cette action.', Boolean(bad || !data?.length));
    load();
  };
  const invite = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError('');
    try {
      const { data } = await sb().auth.getSession();
      await callFunction('admin-invite', Object.fromEntries(new FormData(form)), data.session?.access_token);
      form.reset();
      say('Invitation envoyée.');
      load();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  return (
    <>
      <div className="adm-top"><div><h1>Équipe</h1><p>{boss ? "Chaque rôle n'ouvre que les pages dont la personne a besoin." : "Seul un super administrateur peut inviter une personne ou changer un rôle."}</p></div></div>
      <section className="adm-card">
        {!rows ? <p role="status">Chargement…</p> : (
          <div className="adm-scroll"><table className="adm-list"><thead><tr><th>Personne</th><th>Rôle</th><th>Accès</th><th /></tr></thead><tbody>
            {rows.map((m) => {
              const locked = !boss || m.id === me.id;
              return (
                <tr key={m.id}>
                  <td><div className="adm-who"><span className="adm-initials" aria-hidden="true">{initials(m.full_name || m.email)}</span><div><strong>{m.full_name || m.email}{m.id === me.id && ' (vous)'}</strong><small>{m.email}</small></div></div></td>
                  <td data-label="Rôle"><div>{locked ? ROLES[m.role]?.label ?? "Contrôle d'entrée" : <select aria-label={`Rôle de ${m.full_name || m.email}`} value={m.role} onChange={(e) => change(m, { role: e.target.value as Role })}>{!ROLES[m.role] && <option value={m.role} disabled>Contrôle d&apos;entrée</option>}{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select>}
                    <small>{ROLES[m.role]?.can ?? 'Aucun accès à cet espace'}</small></div></td>
                  <td data-label="Accès"><span className={`adm-tag ${m.is_active ? 'adm-tag--ok' : 'adm-tag--bad'}`}>{m.is_active ? 'Actif' : 'Retiré'}</span></td>
                  <td className="num">{!locked && <button className={`adm-btn ${m.is_active ? 'adm-btn--bad' : ''}`} onClick={() => change(m, { is_active: !m.is_active })}>{m.is_active ? "Retirer l'accès" : "Rendre l'accès"}</button>}</td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
      </section>
      {boss && (
        <form className="adm-card" onSubmit={invite}>
          <h2>Inviter une personne</h2>
          <p className="adm-muted adm-under">Elle reçoit un e-mail avec un lien pour choisir son mot de passe.</p>
          <div className="adm-form">
            <label>Nom<input name="name" required maxLength={80} /></label>
            <label>Adresse e-mail<input name="email" type="email" required /></label>
            <label>Rôle<select name="role" defaultValue="content">{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label} : {r.can.toLowerCase()}</option>)}</select></label>
          </div>
          {error && <p className="notice notice--error" role="alert">{error}</p>}
          <div className="adm-actions"><button className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Envoi…' : "Envoyer l'invitation"}</button></div>
        </form>
      )}
    </>
  );
}
