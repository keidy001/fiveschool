'use client';
import { useCallback, useEffect, useState } from 'react';
import { Prose } from '@/components/prose';
import { explain, fromInput, sb, STATUS, toInput } from '@/lib/admin';
import { useAdmin } from './shell';

function EditionForm() {
  const { edition: e, reloadEdition, say, ask } = useAdmin();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const get = (k: string) => String(f.get(k) ?? '').trim() || null;
    const opens = fromInput(String(f.get('opens')));
    const closes = fromInput(String(f.get('closes')));
    const status = String(f.get('status'));
    setError('');
    if (status === 'voting_open' && (!opens || !closes)) return setError('Indiquez les dates d\u2019ouverture et de clôture avant d\u2019ouvrir les votes.');
    if (opens && closes && opens >= closes) return setError('La clôture doit venir après l\u2019ouverture.');
    if (status !== e.status && !(await ask({ title: `Passer l'édition à « ${STATUS[status]} » ?`, body: 'Le site public change tout de suite.', action: 'Changer l’état' }))) return;
    setBusy(true);
    const { error: bad } = await sb().from('editions').update({
      name: get('name'), status, voting_opens_at: opens, voting_closes_at: closes, show_results: f.get('results') === 'on',
      contact_email: get('email'), contact_phone: get('phone'), contact_address: get('address'), updated_at: new Date().toISOString()
    }).eq('id', e.id);
    setBusy(false);
    if (bad) return setError(explain(bad));
    say('Réglages enregistrés.');
    reloadEdition();
  };
  return (
    <section className="adm-split">
    <div className="adm-split__intro"><h2>Édition et votes</h2><p>L&apos;état et les dates décident si le public peut voter.</p></div>
    <form className="adm-card" onSubmit={submit} key={e.updated_at}>
      <div className="adm-form adm-form--duo">
        <label>Nom<input name="name" required defaultValue={e.name} /></label>
        <label>État<select name="status" defaultValue={e.status}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Ouverture des votes<input name="opens" type="datetime-local" defaultValue={toInput(e.voting_opens_at)} /><small className="adm-muted">Heure de Bamako</small></label>
        <label>Clôture des votes<input name="closes" type="datetime-local" defaultValue={toInput(e.voting_closes_at)} /><small className="adm-muted">Heure de Bamako</small></label>
        <label className="adm-check full"><input type="checkbox" name="results" defaultChecked={e.show_results} />Montrer les voix et le classement au public</label>
        <label>E-mail de contact<input name="email" type="email" defaultValue={e.contact_email ?? ''} /></label>
        <label>Téléphone de contact<input name="phone" type="tel" defaultValue={e.contact_phone ?? ''} /></label>
        <label className="full">Adresse<input name="address" defaultValue={e.contact_address ?? ''} /></label>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="adm-actions"><button className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>
    </section>
  );
}

function Packs() {
  const { edition, say } = useAdmin();
  const [packs, setPacks] = useState<any[]>([]);
  const load = useCallback(async () => {
    const { data } = await sb().from('vote_packs').select('*').eq('edition_id', edition.id).order('sort_order');
    setPacks(data ?? []);
  }, [edition.id]);
  useEffect(() => void load(), [load]);
  const save = async (p: any, ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const n = (k: string) => Math.round(Number(f.get(k)));
    const values = p.is_custom ? { unit_price: n('unit'), min_votes: n('min'), max_votes: n('max') } : { votes: n('votes'), price: n('price') };
    if (p.is_custom && n('min') > n('max')) return say('Le minimum dépasse le maximum.', true);
    const { error } = await sb().from('vote_packs').update({ ...values, is_active: f.get('active') === 'on' }).eq('id', p.id);
    say(error ? explain(error) : 'Prix enregistré.', Boolean(error));
    load();
  };
  return (
    <section className="adm-split">
      <div className="adm-split__intro"><h2>Prix des voix</h2><p>Décochez « Proposé » pour retirer une offre du site sans la supprimer.</p></div>
      <div className="adm-card adm-lines" style={{ '--line-cols': 'minmax(0, 1fr) minmax(0, 1fr) 240px' } as React.CSSProperties}>
      {packs.map((p) => (
        <form className={`adm-line ${p.is_custom ? 'adm-line--named' : ''}`} style={p.is_custom ? { '--line-cols': 'repeat(3, minmax(0, 1fr)) 240px' } as React.CSSProperties : undefined} key={p.id} onSubmit={(ev) => save(p, ev)}>
          {p.is_custom ? <>
            <label><span className="lbl">Voix à l&apos;unité (FCFA)</span><input name="unit" type="number" min={1} required defaultValue={p.unit_price} /></label>
            <label><span className="lbl">Minimum</span><input name="min" type="number" min={1} required defaultValue={p.min_votes ?? 1} /></label>
            <label><span className="lbl">Maximum</span><input name="max" type="number" min={1} required defaultValue={p.max_votes ?? 5000} /></label></> : <>
            <label><span className="lbl">Nombre de voix</span><input name="votes" type="number" min={1} required defaultValue={p.votes} /></label>
            <label><span className="lbl">Prix (FCFA)</span><input name="price" type="number" min={1} required defaultValue={p.price} /></label></>}
          <div className="adm-line__end"><label className="adm-check"><input type="checkbox" name="active" defaultChecked={p.is_active} />Proposé</label><button className="adm-btn">Enregistrer</button></div>
        </form>
      ))}
      </div>
    </section>
  );
}

function Legal() {
  const { say, ask } = useAdmin();
  const [kind, setKind] = useState<'cgv' | 'privacy'>('cgv');
  const [docs, setDocs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const load = useCallback(async () => {
    const { data } = await sb().from('legal_documents').select('*').order('version', { ascending: false });
    setDocs(data ?? []);
  }, []);
  useEffect(() => void load(), [load]);
  const last = docs.find((d) => d.kind === kind);
  useEffect(() => setText(last?.content_md ?? ''), [last]);
  const blanks = text.match(/\[[^\]\n]+\]/g);
  const publish = async () => {
    if (blanks && !(await ask({ title: 'Publier un texte incomplet ?', body: `Il reste ${blanks.length} passage${blanks.length > 1 ? 's' : ''} à compléter entre crochets, dont ${blanks[0]}.`, action: 'Publier quand même' }))) return;
    const { error } = await sb().from('legal_documents').insert({ kind, version: (last?.version ?? 0) + 1, content_md: text.trim(), published_at: new Date().toISOString() });
    say(error ? explain(error) : 'Nouvelle version publiée.', Boolean(error));
    load();
  };
  return (
    <section className="adm-split">
      <div className="adm-split__intro"><h2>Textes légaux</h2><p>Chaque publication crée une nouvelle version, l&apos;ancienne est conservée. « ## » fait un titre, « - » une liste.</p></div>
      <div className="adm-card adm-stack">
      <div className="adm-tabs" role="group" aria-label="Texte"><button aria-pressed={kind === 'cgv'} onClick={() => setKind('cgv')}>Conditions de vote</button><button aria-pressed={kind === 'privacy'} onClick={() => setKind('privacy')}>Confidentialité</button></div>
      <p className="adm-muted">{last ? `Version ${last.version} en ligne.` : 'Aucune version publiée.'}</p>
      {blanks && <p className="notice">À compléter : {[...new Set(blanks)].join(', ')}</p>}
      <label>Texte<textarea style={{ minHeight: 320 }} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <details><summary>Aperçu</summary><Prose text={text} /></details>
      <button className="adm-btn adm-btn--main" disabled={!text.trim() || text.trim() === last?.content_md.trim()} onClick={publish}>Publier cette version</button>
      </div>
    </section>
  );
}

export function Settings() {
  return <><div className="adm-top"><div><h1>Réglages</h1><p>Ce que vous enregistrez ici s&apos;applique au site public.</p></div></div><EditionForm /><Packs /><Legal /></>;
}
