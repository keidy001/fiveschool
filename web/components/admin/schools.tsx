'use client';
import { useCallback, useEffect, useState } from 'react';
import { explain, sb, slugify } from '@/lib/admin';
import { formatNumber } from '@/lib/format';
import { useAdmin } from './shell';

type School = { id: string; name: string; city: string | null; artists: { count: number }[] };
const pupils = (s: School) => s.artists[0]?.count ?? 0;

export function Schools() {
  const { say, ask } = useAdmin();
  const [rows, setRows] = useState<School[] | null>(null);
  const [failed, setFailed] = useState('');
  const [editing, setEditing] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data, error: bad } = await sb().from('schools').select('id,name,city,artists(count)').order('name');
    setFailed(bad ? explain(bad) : '');
    if (data) setRows((data as unknown as School[]).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
  }, []);
  useEffect(() => void load(), [load]);

  const save = async (s: School | null, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const values = { name: String(f.get('name')).trim(), city: String(f.get('city')).trim() || null };
    setError('');
    if (values.name.length < 2) return s ? say('Écrivez le nom de l’établissement.', true) : setError('Écrivez le nom de l’établissement.');
    setBusy(true);
    const { data, error: bad } = s ? await sb().from('schools').update(values).eq('id', s.id).select('id') : await sb().from('schools').insert(values).select('id');
    setBusy(false);
    if (bad || !data?.length) {
      const text = bad?.code === '23505' ? `« ${values.name} » est déjà dans la liste.` : bad ? explain(bad) : 'Votre rôle ne permet pas cette action.';
      return s ? say(text, true) : setError(text);
    }
    if (s) setEditing('');
    else {
      form.reset();
      form.querySelector<HTMLInputElement>('[name=name]')?.focus(); // prêt pour le suivant
    }
    say(s ? 'Établissement enregistré.' : `${values.name} est ajouté.`);
    load();
  };
  const remove = async (s: School) => {
    if (!(await ask({ title: `Supprimer ${s.name} ?`, body: 'Il ne sera plus proposé dans les fiches des candidats.', action: 'Supprimer', bad: true }))) return;
    const { error: bad } = await sb().from('schools').delete().eq('id', s.id);
    say(bad?.code === '23503' ? 'Impossible : des candidats viennent de cet établissement.' : bad ? explain(bad) : 'Établissement supprimé.', Boolean(bad));
    load();
  };
  const q = slugify(query);
  const list = (rows ?? []).filter((s) => !query.trim() || slugify(`${s.name} ${s.city ?? ''}`).includes(q));
  return (
    <>
      <div className="adm-top"><div><h1>Établissements</h1><p>{rows ? `${formatNumber(rows.length)} dans la liste. ` : ''}Ils sont proposés dans la fiche de chaque candidat.</p></div></div>
      <form className="adm-card" onSubmit={(e) => save(null, e)}>
        <h2>Ajouter un établissement</h2>
        <div className="adm-lines" style={{ '--line-cols': 'minmax(0, 2fr) minmax(0, 1fr) auto' } as React.CSSProperties}>
          <div className="adm-line">
            <label>Nom<input name="name" required maxLength={120} placeholder="Lycée, collège ou école" autoComplete="off" /></label>
            <label>Ville (facultatif)<input name="city" maxLength={80} autoComplete="off" /></label>
            <div className="adm-line__end"><button className="adm-btn adm-btn--main" disabled={busy}>Ajouter</button></div>
          </div>
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
      </form>
      <section className="adm-card">
        {failed && <p className="notice notice--error" role="alert">{failed}</p>}
        {!rows ? !failed && <p role="status">Chargement…</p> : (
          <>
            <div className="adm-filters"><label>Rechercher<input type="search" placeholder="Nom ou ville" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
            {list.length > 0 && <div className="adm-scroll"><table className="adm-list">
              <thead><tr><th>Établissement</th><th>Ville</th><th className="num">Candidats</th><th /></tr></thead>
              <tbody>{list.map((s) => editing === s.id ? (
                <tr key={s.id} className="adm-detail"><td colSpan={4}>
                  <form className="adm-detail__in" onSubmit={(e) => save(s, e)} onKeyDown={(e) => e.key === 'Escape' && setEditing('')}>
                    <div className="adm-form">
                      <label>Nom<input name="name" required maxLength={120} defaultValue={s.name} autoFocus />{pupils(s) > 0 && <small>Le nouveau nom s&apos;applique aussi à {pupils(s) > 1 ? `ses ${formatNumber(pupils(s))} candidats` : 'son candidat'}.</small>}</label>
                      <label>Ville (facultatif)<input name="city" maxLength={80} defaultValue={s.city ?? ''} /></label>
                    </div>
                    <div className="adm-row"><button className="adm-btn adm-btn--main" disabled={busy}>Enregistrer</button><button type="button" className="adm-btn" onClick={() => setEditing('')}>Annuler</button></div>
                  </form>
                </td></tr>
              ) : (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong></td><td data-label="Ville">{s.city ?? <span className="adm-muted">Non précisée</span>}</td><td data-label="Candidats" className="num">{formatNumber(pupils(s))}</td>
                  <td><div className="adm-row adm-row--end">{!pupils(s) && <button className="adm-btn adm-btn--quiet" aria-label={`Supprimer ${s.name}`} onClick={() => remove(s)}>Supprimer</button>}
                    <button className="adm-btn" aria-label={`Modifier ${s.name}`} onClick={() => setEditing(s.id)}>Modifier</button></div></td>
                </tr>
              ))}</tbody>
            </table></div>}
            {!list.length && <p className="adm-empty">{rows.length ? 'Aucun établissement ne correspond.' : 'Aucun établissement. Ajoutez le premier.'}</p>}
          </>
        )}
      </section>
    </>
  );
}
