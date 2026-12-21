'use client';
import { useEffect, useState } from 'react';
import { explain, sb } from '@/lib/admin';
import { useAdmin } from './shell';

const WHAT: Record<string, string> = {
  'order.paid': 'Commande payée, voix comptées', 'order.review': 'Commande à vérifier', 'order.refunded': 'Voix retirées : remboursement', 'order.disputed': 'Voix retirées : contestation',
  'order.credited_after_review': 'Voix comptées après vérification', 'order.review_closed': 'Dossier classé sans voix', 'payment.amount_mismatch': 'Montant reçu incorrect',
  'phone.unblocked': 'Numéro débloqué', 'admin_users.invite': 'Invitation envoyée'
};
const TABLE: Record<string, string> = { editions: 'Édition', categories: 'Discipline', artists: 'Fiche candidat', schools: 'Établissement', nominations: 'Candidature', vote_packs: 'Prix', sponsors: 'Partenaire', legal_documents: 'Texte légal', admin_users: 'Équipe' };
const VERB: Record<string, string> = { insert: 'ajout', update: 'modification', delete: 'suppression' };
const label = (action: string) => {
  const [t, v] = action.split('.');
  return WHAT[action] ?? (TABLE[t] ? `${TABLE[t]} : ${VERB[v] ?? v}` : action);
};
const TZ = 'Africa/Bamako';
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
const hourOf = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const PAGE = 100;

export function Journal() {
  const { say } = useAdmin();
  const [rows, setRows] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [more, setMore] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const load = async (from: number) => {
    const { data, error } = await sb().from('audit_logs').select('*').order('id', { ascending: false }).range(from, from + PAGE - 1);
    setLoaded(true);
    if (error) return say(explain(error), true);
    setRows((r) => (from ? [...r, ...data] : data));
    setMore(data.length === PAGE);
  };
  useEffect(() => {
    load(0);
    sb().from('admin_users').select('id,email,full_name').then(({ data }) => setNames(Object.fromEntries((data ?? []).map((m) => [m.id, m.full_name || m.email]))));
  }, []);
  const days: { day: string; rows: any[] }[] = [];
  for (const r of rows) {
    const day = dayOf(r.created_at);
    if (days.at(-1)?.day === day) days.at(-1)!.rows.push(r);
    else days.push({ day, rows: [r] });
  }
  return (
    <>
      <div className="adm-top"><div><h1>Journal</h1><p>Qui a changé quoi, et quand. Heure de Bamako.</p></div></div>
      <section className="adm-card">
        {!loaded ? <p role="status">Chargement…</p> : !rows.length ? <p className="adm-empty">Rien pour l&apos;instant.</p> : days.map((d) => (
          <div className="adm-day" key={d.day}>
            <h2>{d.day[0].toUpperCase() + d.day.slice(1)}</h2>
            <ol>{d.rows.map((r) => (
              <li key={r.id}><time dateTime={r.created_at}>{hourOf(r.created_at)}</time><strong>{label(r.action)}</strong><small>{r.actor_id ? names[r.actor_id] ?? 'Ancien membre' : 'Système'}</small>
                {r.data && <details><summary>Détail</summary><code>{JSON.stringify(r.data, null, 1)}</code></details>}</li>
            ))}</ol>
          </div>
        ))}
        {more && rows.length > 0 && <div className="adm-actions"><button className="adm-btn" onClick={() => load(rows.length)}>Voir plus</button></div>}
      </section>
    </>
  );
}
