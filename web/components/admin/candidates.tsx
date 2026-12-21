'use client';
import { useCallback, useEffect, useState } from 'react';
import { explain, sb, slugify } from '@/lib/admin';
import { formatNumber } from '@/lib/format';
import { removePhoto, uploadPhoto } from '@/lib/photo';
import { useAdmin } from './shell';

type Row = {
  id: string; code: string | null; category_id: string; card_image_url: string | null; is_active: boolean; is_winner: boolean; share_slug: string;
  artists: { id: string; stage_name: string; nickname: string | null; school: string | null; grade: string | null; specialty: string | null; bio: string | null; photo_url: string | null };
  nomination_totals: { total_votes: number } | { total_votes: number }[] | null;
};
const votesOf = (r: Row) => (Array.isArray(r.nomination_totals) ? r.nomination_totals[0] : r.nomination_totals)?.total_votes ?? 0;
const photoOf = (r: Row) => r.card_image_url ?? r.artists.photo_url;
const thumb = (url: string | null) => url?.replace(/^assets\//, '/assets/').replace(/-960\.webp$/, '-480.webp');

const NEW = '+nouveau';
function Editor({ row, categories, schools, nextCode, onDone }: { row: Row | null; categories: any[]; schools: string[]; nextCode: string; onDone: (saved: boolean) => void }) {
  const { say } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [school, setSchool] = useState(row?.artists.school ?? '');
  const [category, setCategory] = useState<string>(row?.category_id ?? categories[0]?.id ?? '');
  const duo = Boolean(categories.find((c) => c.id === category)?.is_duo);
  const [girl, boy] = (row?.artists.stage_name ?? '').split(' & '); // la fille d'abord
  const [files, setFiles] = useState<(File | null)[]>([null, null]); // duo : la fille, puis le garçon
  const [shots, setShots] = useState<(string | undefined)[]>([]);
  useEffect(() => {
    const urls = files.map((f) => (f ? URL.createObjectURL(f) : undefined));
    setShots(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);
  const current = row ? thumb(photoOf(row)) : undefined;
  const pick = (i: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFiles((all) => all.map((x, j) => (j === i ? f : x)));
  };
  const choose = (id: string) => {
    if (Boolean(categories.find((c) => c.id === id)?.is_duo) !== duo) setFiles([null, null]);
    setCategory(id);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? '').trim() || null;
    const chosen = files.filter((x): x is File => Boolean(x));
    if (duo && chosen.length === 1) return setError('Ajoutez aussi l’autre photo : il faut celle de la fille et celle du garçon.');
    setBusy(true);
    setError('');
    let photo: string | null = null;
    try {
      if (chosen.length) photo = await uploadPhoto(...chosen);
      const name = duo ? `${get('girl')} & ${get('boy')}` : get('name')!;
      const person: Record<string, unknown> = { stage_name: name, nickname: get('nickname'), school: get(school === NEW ? 'newSchool' : 'school'), grade: get('grade'), specialty: get('specialty'), bio: get('bio') };
      if (photo) person.photo_url = photo;
      const entry: Record<string, unknown> = { code: get('code'), is_active: f.get('active') === 'on' };
      if (get('category')) entry.category_id = get('category');
      if (photo) entry.card_image_url = null;
      if (row) {
        const a = await sb().from('artists').update(person).eq('id', row.artists.id);
        if (a.error) throw a.error;
        const n = await sb().from('nominations').update(entry).eq('id', row.id);
        if (n.error) throw n.error;
        if (photo) await removePhoto(photoOf(row));
      } else {
        const slug = `${slugify(name)}-${slugify(String(entry.code))}`;
        const a = await sb().from('artists').insert({ ...person, slug }).select('id').single();
        if (a.error) throw a.error;
        const n = await sb().from('nominations').insert({ ...entry, artist_id: a.data.id, share_slug: slug });
        if (n.error) {
          await sb().from('artists').delete().eq('id', a.data.id);
          throw n.error;
        }
      }
      say(row ? 'Candidat enregistré.' : 'Candidat ajouté.');
      onDone(true);
    } catch (err) {
      if (photo) await removePhoto(photo).catch(() => {});
      const x = err as { code?: string; message: string };
      setError(x.code || !(err instanceof Error) ? explain(x) : x.message);
      setBusy(false);
    }
  };
  const a = row?.artists;
  return (
    <form className="adm-card" onSubmit={submit}>
      <h2>{a ? `Modifier ${a.stage_name}` : 'Nouveau candidat'}</h2>
      <div className="adm-editor">
        <div className="adm-editor__photo">
          {duo && (shots[0] || shots[1]) ? <span className="adm-photo adm-photo--big adm-photo--duo">{[0, 1].map((i) => shots[i] ? <img key={i} src={shots[i]} alt={i ? 'Aperçu du garçon' : 'Aperçu de la fille'} /> : <span key={i} />)}</span>
            : shots[0] ?? current ? <img className="adm-photo adm-photo--big" src={shots[0] ?? current} alt="Aperçu" /> : <span className="adm-photo adm-photo--big" />}
          {duo ? <div className="adm-editor__duo">
            <label>Photo de la fille<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick(0)} /></label>
            <label>Photo du garçon<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick(1)} /></label>
            <small>Deux portraits en hauteur, visage au centre. Ils sont réunis côte à côte.{current && ' Pour changer la photo, choisissez les deux.'}</small>
          </div> : <label>Photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick(0)} /><small>Portrait net, visage vers le haut, 960 pixels de côté ou plus.</small></label>}
        </div>
        <div className="adm-editor__fields">
          <fieldset><legend>Identité</legend><div className="adm-form">
            <label className="full">Discipline<select name="category" required value={category} onChange={(e) => choose(e.target.value)} disabled={Boolean(row && votesOf(row) > 0)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              {row && votesOf(row) > 0 && <small>Figée : ce candidat a déjà des voix.</small>}</label>
            {duo ? <>
              <label>Nom de la fille<input name="girl" required maxLength={38} defaultValue={girl} /></label>
              <label>Nom du garçon<input name="boy" required maxLength={38} defaultValue={boy} /></label>
            </> : <label>Nom affiché<input name="name" required maxLength={80} defaultValue={a?.stage_name} /></label>}
            <label>Pseudo (facultatif)<input name="nickname" maxLength={40} defaultValue={a?.nickname ?? ''} /><small>Sans guillemets : le site les ajoute.</small></label>
            <label>Établissement<select name="school" value={school} onChange={(e) => setSchool(e.target.value)}><option value="">Non précisé</option>{schools.map((s) => <option key={s} value={s}>{s}</option>)}<option value={NEW}>Nouvel établissement…</option></select></label>
            {school === NEW && <label>Nom du nouvel établissement<input name="newSchool" required minLength={2} maxLength={120} autoFocus /><small>Il sera ajouté à la liste.</small></label>}
            <label>Classe<input name="grade" maxLength={40} defaultValue={a?.grade ?? ''} /></label>
          </div></fieldset>
          <fieldset><legend>Candidature</legend><div className="adm-form">
            <label>Code de vote<input name="code" required maxLength={12} defaultValue={row?.code ?? nextCode} /></label>
            <label className="full">Spécialité<input name="specialty" maxLength={80} defaultValue={a?.specialty ?? ''} /></label>
            <label className="full">Présentation<textarea name="bio" maxLength={1200} defaultValue={a?.bio ?? ''} /></label>
            <label className="adm-check full"><input type="checkbox" name="active" defaultChecked={row ? row.is_active : true} />Visible sur le site</label>
          </div></fieldset>
        </div>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="adm-actions adm-actions--stick"><button className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button><button type="button" className="adm-btn" onClick={() => onDone(false)}>Annuler</button></div>
    </form>
  );
}

export function Candidates() {
  const { edition, say, ask } = useAdmin();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [schools, setSchools] = useState<string[]>([]);
  const [open, setOpen] = useState<Row | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    const c = await sb().from('categories').select('id,name,is_duo').eq('edition_id', edition.id).order('sort_order');
    const n = await sb().from('nominations').select('id,code,category_id,card_image_url,is_active,is_winner,share_slug,artists(id,stage_name,nickname,school,grade,specialty,bio,photo_url),nomination_totals(total_votes)').in('category_id', (c.data ?? []).map((x) => x.id)).order('code');
    const s = await sb().from('schools').select('name');
    const bad = c.error ?? n.error ?? s.error;
    if (bad) return say(explain(bad), true);
    setSchools(s.data!.map((x) => x.name).sort((a, b) => a.localeCompare(b, 'fr')));
    setCategories(c.data!);
    setRows(n.data as unknown as Row[]);
  }, [edition.id, say]);
  useEffect(() => void load(), [load]);

  const remove = async (r: Row) => {
    if (!(await ask({ title: `Supprimer ${r.artists.stage_name} ?`, body: 'La fiche et la photo sont supprimées définitivement. Pour la retirer du site sans la perdre, masquez-la plutôt.', action: 'Supprimer', bad: true }))) return;
    const n = await sb().from('nominations').delete().eq('id', r.id);
    if (n.error) return say(explain(n.error), true);
    await sb().from('artists').delete().eq('id', r.artists.id);
    await removePhoto(photoOf(r));
    say('Candidat supprimé.');
    load();
  };
  const winner = async (r: Row) => {
    const { error } = await sb().from('nominations').update({ is_winner: !r.is_winner }).eq('id', r.id);
    if (error) return say(explain(error), true);
    say(r.is_winner ? 'Titre de lauréat retiré.' : `${r.artists.stage_name} est lauréat.`);
    load();
  };
  const closed = ['voting_closed', 'archived'].includes(edition.status);
  const codes = (rows ?? []).map((r) => Number(r.code)).filter(Boolean);
  const visible = (rows ?? []).filter((r) => r.is_active).length;
  const q = slugify(query);
  const list = (rows ?? []).filter((r) => !query.trim() || slugify(`${r.artists.stage_name} ${r.artists.nickname ?? ''} ${r.code} ${r.artists.school}`).includes(q));
  return (
    <>
      <div className="adm-top"><div><h1>Candidats</h1>{rows && <p>{formatNumber(rows.length)} au total, dont {formatNumber(visible)} visible{visible > 1 ? 's' : ''} sur le site.</p>}</div>{!open && <button className="adm-btn adm-btn--main" disabled={!categories.length} onClick={() => setOpen('new')}>Ajouter un candidat</button>}</div>
      {open ? (
        <Editor key={open === 'new' ? 'new' : open.id} row={open === 'new' ? null : open} categories={categories} schools={schools} nextCode={String(Math.max(100, ...codes) + 1)} onDone={(saved) => { setOpen(null); if (saved) load(); }} />
      ) : !rows ? <p role="status">Chargement…</p> : (
        <section className="adm-card">
          <div className="adm-filters"><label>Rechercher<input type="search" placeholder="Nom, pseudo, code ou lycée" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
          {list.length > 0 && <div className="adm-scroll"><table className="adm-list">
            <thead><tr><th>Candidat</th><th>Code</th><th>Discipline</th><th className="num">Voix</th><th>État</th><th /></tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id}>
                <td><div className="adm-who"><img className="adm-photo" src={thumb(photoOf(r)) ?? 'data:,'} alt="" /><div><strong>{r.artists.stage_name}</strong>{r.artists.nickname && <small>« {r.artists.nickname} »</small>}<small>{r.artists.school}</small></div></div></td>
                <td data-label="Code" className="adm-code">{r.code}</td><td data-label="Discipline">{categories.find((c) => c.id === r.category_id)?.name}</td><td data-label="Voix" className="num">{formatNumber(votesOf(r))}</td>
                <td data-label="État"><div className="adm-tags"><span className={`adm-tag ${r.is_active ? 'adm-tag--ok' : ''}`}>{r.is_active ? 'Visible' : 'Masqué'}</span>{r.is_winner && <span className="adm-tag adm-tag--warn">Lauréat</span>}</div></td>
                <td><div className="adm-row adm-row--end">{votesOf(r) === 0 && <button className="adm-btn adm-btn--quiet" aria-label={`Supprimer ${r.artists.stage_name}`} onClick={() => remove(r)}>Supprimer</button>}
                  <button className="adm-btn" aria-label={`Modifier ${r.artists.stage_name}`} onClick={() => setOpen(r)}>Modifier</button>
                  {closed && <button className="adm-btn" onClick={() => winner(r)}>{r.is_winner ? 'Retirer le titre' : 'Lauréat'}</button>}</div></td>
              </tr>))}</tbody>
          </table></div>}
          {!list.length && <p className="adm-empty">{rows.length ? 'Aucun candidat ne correspond.' : 'Aucun candidat. Ajoutez le premier.'}</p>}
        </section>
      )}
    </>
  );
}
