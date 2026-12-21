'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { explain, sb, STATUS } from '@/lib/admin';
import { deadline, fcfa, formatNumber, methodLabel } from '@/lib/format';
import { useAdmin } from './shell';

type Stats = {
  recette: number; recette_jour: number; commandes_payees: number; en_attente: number; a_verifier: number; voix: number;
  par_jour: { jour: string; montant: number; voix: number }[]; par_moyen: { moyen: string; nombre: number; montant: number }[];
};
const day = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function Dashboard() {
  const { edition } = useAdmin();
  const [s, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      const { data, error: bad } = await sb().rpc('admin_stats', { p_edition_id: edition.id });
      if (bad) setError(explain(bad));
      else { setStats(data as Stats); setError(''); }
    };
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [edition.id]);
  const max = Math.max(1, ...(s?.par_jour.map((d) => d.montant) ?? []));
  const total = Math.max(1, (s?.par_moyen ?? []).reduce((sum, m) => sum + m.montant, 0));
  return (
    <>
      <div className="adm-top"><div><h1>Tableau de bord</h1><p><span className={`adm-tag ${edition.status === 'voting_open' ? 'adm-tag--ok' : ''}`}>{STATUS[edition.status]}{edition.status === 'voting_open' && ` jusqu'au ${deadline(edition.voting_closes_at)}`}</span></p></div></div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {!s ? !error && <p role="status">Chargement…</p> : (
        <>
          {s.a_verifier > 0 && (
            <div className="adm-alert"><p><strong>{s.a_verifier} paiement{s.a_verifier > 1 ? 's' : ''} à vérifier</strong>Ces voix ne sont pas comptées tant que vous n&apos;avez pas tranché.</p>
              <Link className="adm-btn adm-btn--main" href="/admin/paiements?vue=a-verifier">Ouvrir les dossiers</Link></div>
          )}
          <section className="adm-card adm-sum" aria-label="Chiffres du concours">
            <div className="adm-sum__main"><dl><dt>Recette totale</dt><dd>{fcfa(s.recette)}</dd></dl><p>dont <strong>{fcfa(s.recette_jour)}</strong> aujourd&apos;hui</p></div>
            <dl className="adm-sum__rest">
              {([['Voix', s.voix], ['Commandes payées', s.commandes_payees], ['Paiements en attente', s.en_attente]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{formatNumber(v)}</dd></div>)}
            </dl>
          </section>
          <div className="adm-cols">
          <section className="adm-card">
            <h2>Recette des 14 derniers jours</h2>
            <div className="adm-chartwrap">
              <div className="adm-chart">
                {s.par_jour.map((d) => (
                  <button type="button" className="adm-bar" key={d.jour} aria-label={`${day(d.jour)} : ${fcfa(d.montant)}, ${formatNumber(d.voix)} voix`}>
                    <i style={{ height: `${(d.montant / max) * 100}%` }} /><span><strong>{fcfa(d.montant)}</strong>, {formatNumber(d.voix)} voix, {day(d.jour)}</span>
                  </button>
                ))}
              </div>
              <p className="adm-axis"><span>{day(s.par_jour[0].jour)}</span><span>Meilleur jour : {fcfa(Math.max(...s.par_jour.map((d) => d.montant)))}</span><span>Aujourd&apos;hui</span></p>
            </div>
            <details><summary>Voir les chiffres</summary><div className="adm-scroll"><table><thead><tr><th>Jour</th><th className="num">Recette</th><th className="num">Voix</th></tr></thead>
              <tbody>{s.par_jour.map((d) => <tr key={d.jour}><td>{day(d.jour)}</td><td className="num">{fcfa(d.montant)}</td><td className="num">{formatNumber(d.voix)}</td></tr>)}</tbody></table></div></details>
          </section>
          <section className="adm-card">
            <h2>Par moyen de paiement</h2>
            {s.par_moyen.length ? (
              <ul className="adm-shares">{s.par_moyen.map((m) => (
                <li key={m.moyen}><div><span>{methodLabel(m.moyen)}</span><span>{fcfa(m.montant)}</span></div>
                  <i aria-hidden="true"><b style={{ width: `${(m.montant / total) * 100}%` }} /></i>
                  <small>{formatNumber(m.nombre)} paiement{m.nombre > 1 ? 's' : ''}, {Math.round((m.montant / total) * 100)} % de la recette</small></li>
              ))}</ul>
            ) : <p className="adm-muted">Aucun paiement pour l&apos;instant.</p>}
          </section>
          </div>
        </>
      )}
    </>
  );
}
