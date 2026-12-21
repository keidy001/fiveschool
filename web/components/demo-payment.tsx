'use client';
import { useEffect, useState } from 'react';
import { callFunction } from '@/lib/api';
import { fcfa } from '@/lib/format';

export function DemoPayment() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setQ(new URLSearchParams(location.search)), []);
  const answer = async (accept: boolean) => {
    setBusy(true);
    try {
      await callFunction('demo-payment', { token: q?.get('facture'), accept });
      location.replace(`/mes-votes?commande=${encodeURIComponent(q?.get('commande') ?? '')}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="solo">
      <h1>Paiement de démonstration</h1>
      <p>Cette page remplace celle du prestataire tant qu&apos;il n&apos;est pas choisi. Aucun argent n&apos;est débité. Montant simulé : <strong>{fcfa(Number(q?.get('montant')) || 0)}</strong>.</p>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button type="button" className="btn btn--gold btn--lg" disabled={busy || !q} onClick={() => answer(true)}>Simuler un paiement réussi</button>
      <button type="button" className="btn btn--outline" disabled={busy || !q} onClick={() => answer(false)}>Simuler un refus</button>
    </div>
  );
}
