'use client';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { explain, ORDER_STATUS, sb } from '@/lib/admin';
import { dateTime, fcfa, formatNumber, methodLabel } from '@/lib/format';
import { useAdmin } from './shell';

type Order = {
  id: string; reference: string; status: string; phone: string | null; total_amount: number; created_at: string; paid_at: string | null;
  review_reason: string | null; reviewed_at: string | null;
  order_vote_items: { votes: number; nominations: { code: string | null; artists: { stage_name: string } } }[];
  payments: { operator: string | null; provider: string; provider_ref: string | null; status: string }[];
};
const FIELDS = 'id,reference,status,phone,total_amount,created_at,paid_at,review_reason,reviewed_at,order_vote_items(votes,nominations(code,artists(stage_name))),payments(operator,provider,provider_ref,status)';
const REASON: Record<string, string> = {
  montant_incoherent: "Le montant reçu n'est pas celui de la commande.", double_paiement: 'La commande a été payée deux fois.',
  numero_bloque: 'Le numéro est bloqué.', paiement_tardif: 'Le paiement a été confirmé après la clôture des votes.'
};
const PAGE = 50;
const tone = (s: string) => (s === 'paid' ? 'adm-tag--ok' : s === 'pending' ? 'adm-tag--warn' : ['disputed', 'failed'].includes(s) ? 'adm-tag--bad' : '');

function Actions({ o, onDone }: { o: Order; onDone: () => void }) {
  const { say, ask } = useAdmin();
  const [mode, setMode] = useState<'' | 'revoke' | 'close'>('');
  const [busy, setBusy] = useState(false);
  const pending = Boolean(o.review_reason && !o.reviewed_at);
  const run = async (name: string, args: object, done: string) => {
    setBusy(true);
    const { error } = await sb().rpc(name, args);
    setBusy(false);
    if (error) return say(explain(error), true);
    say(done);
    onDone();
  };
  if (mode) {
    return (
      <form className="adm-form" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (mode === 'close') run('admin_close_review', { p_order_id: o.id, p_note: f.get('reason') }, 'Dossier classé sans créditer de voix.');
        else run('admin_revoke_order', { p_order_id: o.id, p_outcome: f.get('outcome'), p_reason: f.get('reason'), p_block_phone: f.get('block') === 'on' }, 'Voix retirées du classement.');
      }}>
        {mode === 'revoke' && <>
          <p className="full notice">Ceci retire les voix du classement. Rendez l&apos;argent depuis l&apos;espace de votre prestataire de paiement : ce bouton ne le fait pas.</p>
          <label>Raison<select name="outcome"><option value="refunded">Remboursée</option><option value="disputed">Contestée ou frauduleuse</option></select></label></>}
        <label>Motif, inscrit au journal<input name="reason" required minLength={3} maxLength={300} /></label>
        {mode === 'revoke' && o.phone && <label className="adm-check"><input type="checkbox" name="block" />Bloquer aussi le {o.phone}</label>}
        <div className="full adm-row"><button className={`adm-btn ${mode === 'close' ? 'adm-btn--main' : 'adm-btn--danger'}`} disabled={busy}>{mode === 'close' ? 'Classer le dossier' : 'Retirer les voix'}</button><button type="button" className="adm-btn" onClick={() => setMode('')}>Annuler</button></div>
      </form>
    );
  }
  return (
    <div className="adm-row">
      {pending && o.review_reason === 'paiement_tardif' && o.status === 'paid' && <button className="adm-btn adm-btn--main" disabled={busy} onClick={async () => (await ask({ title: 'Compter ces voix maintenant ?', body: 'Elles s’ajoutent tout de suite au classement.', action: 'Compter les voix' })) && run('admin_credit_order', { p_order_id: o.id }, 'Voix comptées.')}>Compter les voix</button>}
      {pending && <button className="adm-btn" onClick={() => setMode('close')}>Classer sans voix</button>}
      {o.status === 'paid' && <button className="adm-btn adm-btn--bad" onClick={() => setMode('revoke')}>Retirer les voix</button>}
    </div>
  );
}

function Blocked() {
  const { say } = useAdmin();
  const [rows, setRows] = useState<{ phone: string; reason: string | null; blocked_at: string }[] | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb().from('blocked_phones').select('phone,reason,blocked_at').order('blocked_at', { ascending: false }).limit(500);
    if (error) say(explain(error), true);
    setRows(data ?? []);
  }, [say]);
  useEffect(() => void load(), [load]);
  const free = async (phone: string) => {
    const { error } = await sb().rpc('admin_unblock_phone', { p_phone: phone });
    say(error ? explain(error) : `${phone} peut voter à nouveau.`, Boolean(error));
    load();
  };
  if (!rows) return <p role="status">Chargement…</p>;
  if (!rows.length) return <p className="adm-empty">Aucun numéro bloqué.</p>;
  return (
    <div className="adm-scroll"><table className="adm-list"><thead><tr><th>Numéro</th><th>Motif</th><th>Depuis</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.phone}><td className="adm-code">{r.phone}</td><td data-label="Motif">{r.reason}</td><td data-label="Depuis">{dateTime(r.blocked_at)}</td><td className="num"><button className="adm-btn" onClick={() => free(r.phone)}>Débloquer</button></td></tr>)}
    </tbody></table></div>
  );
}

export function Payments() {
  const { edition, say, reviews, reloadReviews } = useAdmin();
  const [tab, setTab] = useState<'review' | 'all' | 'blocked'>(useSearchParams().get('vue') === 'a-verifier' ? 'review' : 'all'); // lien du tableau de bord
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Order[] | null>(null);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.replace(/[^0-9a-zA-Z-]/g, '')); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const request = useCallback((from: number, to: number) => {
    let q = sb().from('orders').select(FIELDS, { count: 'exact' }).eq('edition_id', edition.id).eq('kind', 'vote').order('created_at', { ascending: false }).order('id').range(from, to);
    if (tab === 'review') q = q.not('review_reason', 'is', null).is('reviewed_at', null);
    else if (status) q = q.eq('status', status);
    if (query) q = q.or(`reference.ilike.*${query}*,phone.ilike.*${query}*`);
    return q;
  }, [edition.id, tab, status, query]);
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    reloadReviews();
    if (tab === 'blocked') return;
    const { data, error, count: n } = await request(page * PAGE, page * PAGE + PAGE - 1);
    if (mine !== turn.current) return; // une demande plus récente est partie
    if (error) say(explain(error), true);
    setRows((data as unknown as Order[]) ?? []);
    setCount(n ?? 0);
  }, [tab, page, request, reloadReviews, say]);
  useEffect(() => void load(), [load]);

  const download = async () => {
    setExporting(true);
    const all: Order[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await request(from, from + 999);
      if (error) { setExporting(false); return say(explain(error), true); }
      all.push(...(data as unknown as Order[]));
      if (data.length < 1000) break;
    }
    // Un texte commençant par = + - @ serait exécuté comme une formule par le tableur
    const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
    const lines = all.map((o) => {
      const i = o.order_vote_items[0];
      return [o.reference, ORDER_STATUS[o.status], o.created_at, o.paid_at, i?.nominations.artists.stage_name, i?.nominations.code, i?.votes, o.total_amount, methodLabel(o.payments[0]?.operator ?? null), o.phone?.replace('+', ''), o.payments[0]?.provider, o.payments[0]?.provider_ref, o.review_reason].map(cell).join(';');
    });
    const head = ['Référence', 'État', 'Créée (UTC)', 'Payée (UTC)', 'Candidat', 'Code', 'Voix', 'Montant FCFA', 'Moyen', 'Téléphone', 'Prestataire', 'Réf. prestataire', 'À vérifier'].map(cell).join(';');
    const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `paiements-${edition.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExporting(false);
  };
  const go = (t: typeof tab) => { setTab(t); setPage(0); setRows(null); setOpen(''); };
  const pages = Math.max(1, Math.ceil(count / PAGE));
  return (
    <>
      <div className="adm-top"><div><h1>Paiements</h1><p>Suivez les commandes, tranchez les dossiers à vérifier et retirez des voix si besoin.</p></div>{tab !== 'blocked' && <button className="adm-btn" disabled={exporting || !count} onClick={download}>{exporting ? 'Préparation…' : 'Télécharger pour Excel'}</button>}</div>
      <div className="adm-tabs" role="group" aria-label="Affichage">
        <button aria-pressed={tab === 'all'} onClick={() => go('all')}>Toutes les commandes</button>
        <button aria-pressed={tab === 'review'} onClick={() => go('review')}>À vérifier{reviews > 0 && <span className="adm-count">{formatNumber(reviews)}</span>}</button>
        <button aria-pressed={tab === 'blocked'} onClick={() => go('blocked')}>Numéros bloqués</button>
      </div>
      <section className="adm-card adm-stack">
        {tab === 'blocked' ? <Blocked /> : (
          <>
            <div className="adm-filters">
              <label>Rechercher<input type="search" placeholder="Référence ou numéro" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
              {tab === 'all' && <label>État<select value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}><option value="">Tous</option>{Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
            </div>
            {!rows ? <p role="status">Chargement…</p> : !rows.length ? <p className="adm-empty">{tab === 'review' ? 'Aucun dossier à vérifier.' : 'Aucune commande ne correspond.'}</p> : (
              <div className="adm-scroll"><table className="adm-list">
                <thead><tr><th>Commande</th><th>Candidat</th><th className="num">Voix</th><th className="num">Montant</th><th>Payeur</th><th>État</th><th /></tr></thead>
                <tbody>{rows.map((o) => {
                  const i = o.order_vote_items[0];
                  const pay = o.payments.find((p) => p.status === 'succeeded') ?? o.payments[0];
                  const pending = o.review_reason && !o.reviewed_at;
                  return [
                    <tr key={o.id}>
                      <td><div><strong className="adm-code">{o.reference}</strong><small>{dateTime(o.created_at)}</small></div></td>
                      <td data-label="Candidat">{i?.nominations.artists.stage_name}</td><td data-label="Voix" className="num">{formatNumber(i?.votes ?? 0)}</td><td data-label="Montant" className="num">{fcfa(o.total_amount)}</td>
                      <td data-label="Payeur"><div>{o.phone ?? 'Carte'}<small>{methodLabel(pay?.operator ?? null)}</small></div></td>
                      <td data-label="État"><div className="adm-tags"><span className={`adm-tag ${tone(o.status)}`}>{ORDER_STATUS[o.status]}</span>{pending && <span className="adm-tag adm-tag--warn">À vérifier</span>}</div></td>
                      <td className="num">{(pending || o.status === 'paid') && <button className="adm-btn" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? '' : o.id)}>{open === o.id ? 'Fermer' : 'Gérer'}</button>}</td>
                    </tr>,
                    open === o.id && <tr className="adm-detail" key={`${o.id}-d`}><td colSpan={7}><div className="adm-detail__in">
                      {o.review_reason && <p><strong>{REASON[o.review_reason] ?? o.review_reason}</strong>{o.reviewed_at && ` Dossier classé le ${dateTime(o.reviewed_at)}.`}</p>}
                      <p className="adm-muted">Prestataire {pay?.provider}, référence {pay?.provider_ref ?? 'aucune'}{o.paid_at && `, payée le ${dateTime(o.paid_at)}`}</p>
                      <Actions o={o} onDone={() => { setOpen(''); load(); }} />
                    </div></td></tr>
                  ];
                })}</tbody>
              </table></div>
            )}
            {pages > 1 && <div className="adm-pager"><button className="adm-btn" disabled={!page} onClick={() => setPage(page - 1)}>Précédent</button><span>Page {page + 1} sur {formatNumber(pages)}</span><button className="adm-btn" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Suivant</button></div>}
          </>
        )}
      </section>
    </>
  );
}
