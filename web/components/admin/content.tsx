'use client';
import { useCallback, useEffect, useState } from 'react';
import { explain, sb, slugify } from '@/lib/admin';
import { useAdmin } from './shell';

export function Content() {
  const { edition, say, ask } = useAdmin();
  const [cats, setCats] = useState<any[]>([]);
  const [sponsors, setSponsors] = useState<any[]>([]);
  const load = useCallback(async () => {
    const [c, s] = await Promise.all([
      sb().from('categories').select('*').eq('edition_id', edition.id).order('sort_order'),
      sb().from('sponsors').select('*').eq('edition_id', edition.id).order('sort_order')
    ]);
    if (c.error || s.error) say(explain(c.error ?? s.error), true);
    setCats(c.data ?? []);
    setSponsors(s.data ?? []);
  }, [edition.id, say]);
  useEffect(() => void load(), [load]);

  const done = (error: any, text: string) => {
    say(error ? explain(error) : text, Boolean(error));
    if (!error) load();
  };
  const read = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    return (k: string) => String(f.get(k) ?? '').trim();
  };
  const saveCat = async (c: any, e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    const v = read(e);
    const values = { name: v('name'), sort_order: Number(v('order')) || 0, is_active: v('active') === 'on', is_duo: v('duo') === 'on' };
    const { error } = c ? await sb().from('categories').update(values).eq('id', c.id) : await sb().from('categories').insert({ ...values, slug: slugify(values.name), edition_id: edition.id });
    if (!c && !error) form.reset();
    done(error, 'Discipline enregistrée.');
  };
  const saveSponsor = async (s: any, e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    const v = read(e);
    const values = { name: v('name'), tier: v('tier') || null, website_url: v('url') || null, sort_order: Number(v('order')) || 0 };
    const { error } = s ? await sb().from('sponsors').update(values).eq('id', s.id) : await sb().from('sponsors').insert({ ...values, edition_id: edition.id });
    if (!s && !error) form.reset();
    done(error, 'Partenaire enregistré.');
  };
  const drop = async (table: string, id: string, name: string) => {
    if (!(await ask({ title: `Supprimer « ${name} » ?`, body: "Ce partenaire disparaît de la page d'accueil.", action: 'Supprimer', bad: true }))) return;
    done((await sb().from(table).delete().eq('id', id)).error, 'Supprimé.');
  };
  return (
    <>
      <div className="adm-top"><div><h1>Disciplines et partenaires</h1><p>Le plus petit numéro d&apos;ordre s&apos;affiche en premier sur le site.</p></div></div>
      <section className="adm-card">
        <h2>Disciplines</h2>
        <p className="adm-muted adm-under">« Duo » : chaque candidature réunit une fille et un garçon. Une discipline apparaît sur le site dès son premier candidat visible.</p>
        <div className="adm-lines" style={{ '--line-cols': 'minmax(0, 1fr) 100px 310px' } as React.CSSProperties}>
          {[...cats, null].map((c) => (
            <form className={`adm-line ${c ? '' : 'adm-line--new'}`} key={c?.id ?? 'new'} onSubmit={(e) => saveCat(c, e)}>
              <label><span className="lbl">{c ? 'Nom' : 'Nouvelle discipline'}</span><input name="name" required maxLength={60} defaultValue={c?.name} /></label>
              <label><span className="lbl">Ordre</span><input name="order" type="number" key={c ? 'order' : cats.length} defaultValue={c?.sort_order ?? cats.length + 1} /></label>
              <div className="adm-line__end"><label className="adm-check" title="Chaque candidature réunit une fille et un garçon"><input type="checkbox" name="duo" defaultChecked={c?.is_duo ?? false} />Duo</label><label className="adm-check"><input type="checkbox" name="active" defaultChecked={c?.is_active ?? true} />Visible</label><button className="adm-btn">{c ? 'Enregistrer' : 'Ajouter'}</button></div>
            </form>
          ))}
        </div>
      </section>
      <section className="adm-card">
        <h2>Partenaires</h2>
        <p className="adm-muted adm-under">N&apos;ajoutez que des partenaires qui ont donné leur accord : ils apparaissent sur la page d&apos;accueil.</p>
        <div className="adm-lines" style={{ '--line-cols': 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.2fr) 80px 232px' } as React.CSSProperties}>
          {[...sponsors, null].map((s) => (
            <form className={`adm-line ${s ? '' : 'adm-line--new'}`} key={s?.id ?? 'new'} onSubmit={(e) => saveSponsor(s, e)}>
              <label><span className="lbl">{s ? 'Nom' : 'Nouveau partenaire'}</span><input name="name" required maxLength={80} defaultValue={s?.name} /></label>
              <label><span className="lbl">Rôle</span><input name="tier" maxLength={80} placeholder="Partenaire officiel" defaultValue={s?.tier ?? ''} /></label>
              <label><span className="lbl">Site web</span><input name="url" type="url" pattern="https://.*" placeholder="https://" defaultValue={s?.website_url ?? ''} /></label>
              <label><span className="lbl">Ordre</span><input name="order" type="number" key={s ? 'order' : sponsors.length} defaultValue={s?.sort_order ?? sponsors.length + 1} /></label>
              <div className="adm-line__end">{s && <button type="button" className="adm-btn adm-btn--quiet" onClick={() => drop('sponsors', s.id, s.name)}>Supprimer</button>}<button className="adm-btn">{s ? 'Enregistrer' : 'Ajouter'}</button></div>
            </form>
          ))}
        </div>
      </section>
    </>
  );
}
