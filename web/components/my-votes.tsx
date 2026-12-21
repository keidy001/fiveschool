'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { type ApiError, callFunction, deviceId } from '@/lib/api';
import { confetti } from '@/lib/confetti';
import { dateTime, fcfa, formatNumber, methodLabel } from '@/lib/format';
import type { MyOrder } from '@/lib/types';
import { useLive } from './live';

type Status = { order_id: string; reference: string; status: MyOrder['status']; amount: number; a_verifier: boolean; paid_at: string | null; votes: number; nomination_id: string };

const LABEL: Record<MyOrder['status'], string> = {
  pending: 'Paiement en attente', paid: 'Voix comptées', failed: 'Paiement refusé', cancelled: 'Paiement annulé',
  expired: 'Paiement expiré', refunded: 'Remboursé', disputed: 'Paiement contesté'
};

/** Suit la commande au retour du paiement. « Payé » ne s'affiche que sur réponse du serveur. */
function CurrentOrder({ id }: { id: string }) {
  const { nominees, openVote, refreshOrders, edition, phase } = useLive();
  const [order, setOrder] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    let tries = 0;
    const check = async () => {
      const device = deviceId(false);
      if (!device) return setError('Cette commande vient d\u2019un autre navigateur. Rouvrez le site dans celui que vous avez utilisé pour voter.');
      let done = false;
      try {
        const o = await callFunction<Status>('order-status', { order_id: id, device_id: device });
        if (gone) return;
        setOrder(o);
        setError('');
        done = o.status !== 'pending' || o.a_verifier;
        if (o.status === 'paid' && !o.a_verifier && Date.now() - Date.parse(o.paid_at ?? '') < 600_000) confetti();
        if (done) refreshOrders();
      } catch (e) {
        if (gone) return;
        setError((e as Error).message);
        done = ['COMMANDE_INTROUVABLE', 'REQUETE_INVALIDE'].includes((e as ApiError).code);
      }
      tries++;
      if (tries > 10) setSlow(true);
      if (!done) timer = setTimeout(check, tries < 30 ? 4500 : 20_000);
    };
    check();
    return () => { gone = true; clearTimeout(timer); };
  }, [id, refreshOrders]);

  const n = nominees.find((x) => x.id === order?.nomination_id);
  if (error && !order) return <div className="order-now"><p className="notice notice--error" role="alert">{error}</p></div>;
  if (!order || (order.status === 'pending' && !order.a_verifier)) {
    return (
      <div className="order-now wait">
        <div className="wait__phone" aria-hidden="true"><span /></div>
        <h2>Vérification du paiement</h2>
        <p aria-live="polite">{slow ? 'La confirmation tarde. Vous pouvez fermer cette page : vos voix seront ajoutées dès que le paiement sera confirmé.' : 'Nous attendons la confirmation de votre paiement.'}</p>
        <ol className="wait__steps"><li className="is-done">Commande créée</li><li className="is-current">Validation du paiement</li><li>Voix ajoutées au classement</li></ol>
      </div>
    );
  }
  if (order.a_verifier) {
    return (
      <div className="order-now"><h2>Votre paiement est en cours d&apos;examen</h2>
        <p>Les voix de la commande {order.reference} ne sont pas encore comptées : l&apos;organisation doit la vérifier. Gardez cette référence{edition.contactPhone ? ` et contactez le ${edition.contactPhone} si besoin` : ''}.</p></div>
    );
  }
  if (order.status !== 'paid') {
    return (
      <div className="order-now"><h2>{LABEL[order.status]}</h2>
        <p>{order.status === 'refunded' || order.status === 'disputed' ? 'Les voix de cette commande ont été retirées.' : "Aucune voix n'a été ajoutée."} Référence {order.reference}.</p>
        {n && phase === 'open' && <button type="button" className="btn btn--gold" onClick={() => openVote(n.id)}>Voter à nouveau pour {n.name}</button>}</div>
    );
  }
  return (
    <div className="order-now modal-success">
      <div className="success-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M5 12.5 10 17.5 19.5 7" /></svg></div>
      <h2>Vos voix sont comptées</h2>
      <p>Merci pour votre soutien{n ? ` à ${n.name}` : ''}.</p>
      <div className="receipt-slot"><div className="receipt-box">
        <div className="receipt-total">+{formatNumber(order.votes)} voix</div>
        {n && <div className="receipt-row"><span>Candidat</span><strong>{n.name}</strong></div>}
        <div className="receipt-row"><span>Montant</span><strong>{fcfa(order.amount)}</strong></div>
        {order.paid_at && <div className="receipt-row"><span>Date</span><strong>{dateTime(order.paid_at)}</strong></div>}
        <div className="receipt-row"><span>Référence</span><strong>{order.reference}</strong></div>
      </div></div>
      <div className="modal-success__actions">
        <Link href="/classement" className="btn btn--gold">Voir le classement</Link>
        {n && <Link href={`/candidats/${n.slug}`} className="btn btn--outline">Voir son profil</Link>}
      </div>
    </div>
  );
}

export function MyVotes() {
  const { orders } = useLive();
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => setCurrent(new URLSearchParams(location.search).get('commande')), []);
  const list = orders.filter((o) => o.order_id !== current);
  return (
    <>
      <section className="page-top"><div className="container narrow"><h1>Mes votes</h1><p className="page-top__lead">Vos reçus sont liés à ce navigateur, sans compte à créer.</p></div></section>
      <section className="section section--list"><div className="container narrow">
        {current && <CurrentOrder id={current} />}
        {list.length > 0 && (
          <div className="space-list">
            {list.map((o) => (
              <div className="space-item" key={o.order_id}>
                <div><strong>{o.nominee_name}</strong>{o.voix_creditees && <span className="badge-gold"> +{formatNumber(o.votes)} voix</span>}
                  <small>{o.a_verifier ? "En cours d'examen" : LABEL[o.status]}, {dateTime(o.paid_at ?? o.created_at)}</small></div>
                <div className="space-item__side"><strong>{fcfa(o.amount)}</strong><small>{methodLabel(o.operator)}</small><small>{o.reference}</small>
                  {o.status === 'pending' && !o.a_verifier && <a href={`/mes-votes?commande=${o.order_id}`}>Vérifier</a>}</div>
              </div>
            ))}
          </div>
        )}
        {!current && !list.length && <div className="empty-state"><p>Vous n&apos;avez pas encore voté depuis ce navigateur.</p><Link href="/candidats" className="btn btn--gold">Choisir un candidat</Link></div>}
      </div></section>
    </>
  );
}
