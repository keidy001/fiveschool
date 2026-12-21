'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ApiError, callFunction, deviceId } from '@/lib/api';
import { byVotes, fcfa, formatNumber, methodLabel, METHODS, ordinal, priceOf, rankOf } from '@/lib/format';
import type { Nominee } from '@/lib/types';
import { Photo, Pseudo } from './bits';
import { useLive } from './live';

type Options = { open: boolean; methods: string[]; demo: boolean };

function Impact({ n, votes }: { n: Nominee; votes: number }) {
  const { nominees } = useLive();
  const after = n.votes + votes;
  const now = rankOf(nominees, n);
  const ahead = nominees.filter((x) => x.id !== n.id && x.votes >= after).sort(byVotes);
  const then = ahead.length + 1;
  return (
    <p className={`impact ${then < now ? 'is-gain' : ''}`} aria-live="polite">
      {then < now ? <>Au classement général : du {ordinal(now)} au <strong>{ordinal(then)} rang</strong>.</>
        : now === 1 || !ahead.length ? <>Avec ces voix : <strong>{formatNumber(after)}</strong>, en tête.</>
        : <>Il manquera ensuite <strong>{formatNumber(ahead[ahead.length - 1].votes - after + 1)} voix</strong> pour passer {ordinal(ahead.length)}.</>}
    </p>
  );
}

export function VoteDialog({ nominee: n, onClose }: { nominee: Nominee; onClose: () => void }) {
  const { pricing, categories, edition } = useLive();
  const [text, setText] = useState(String(pricing.preferred));
  const [options, setOptions] = useState<Options | null>(null);
  const [method, setMethod] = useState('');
  const [phone, setPhone] = useState('');
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<{ phone?: string; terms?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const attempt = useRef({ what: '', key: '' });
  const modal = useRef<HTMLDivElement>(null);

  const votes = Math.max(pricing.min, Math.min(pricing.max, Math.floor(Number(text)) || pricing.min));
  const amount = priceOf(pricing, votes);

  const loadOptions = () => callFunction<Options>('payment-options', {}).then((o) => {
    setOptions(o);
    setMethod((m) => (o.methods.includes(m) ? m : o.methods[0] ?? ''));
    setErrors({});
  }).catch((e: Error) => setErrors({ form: e.message }));

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    modal.current?.focus();
    loadOptions();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    // Retour depuis la page de paiement : le bouton redevient utilisable
    // et une nouvelle tentative ouvre une nouvelle page, l'ancienne expire en quelques minutes.
    const shown = () => { setBusy(false); attempt.current.what = ''; };
    document.addEventListener('keydown', key);
    addEventListener('pageshow', shown);
    return () => {
      document.removeEventListener('keydown', key);
      removeEventListener('pageshow', shown);
      setTimeout(() => before?.focus());
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!options) return void loadOptions();
    const digits = phone.replace(/\D/g, '');
    const next: typeof errors = {};
    if (method !== 'card' && !/^[5-9]\d{7}$/.test(digits)) next.phone = 'Entrez les 8 chiffres de votre numéro malien.';
    if (!terms) next.terms = 'Acceptez les conditions pour continuer.';
    setErrors(next);
    if (next.phone) return document.getElementById('voterPhone')?.focus();
    if (next.terms) return document.getElementById('voteTerms')?.focus();

    const device = deviceId(true);
    if (!device) return setErrors({ form: 'Votre navigateur bloque le stockage. Désactivez la navigation privée pour voter.' });
    // Même demande après un échec réseau : même clé, donc jamais deux commandes
    const what = [n.id, votes, method, digits].join();
    if (attempt.current.what !== what) attempt.current = { what, key: crypto.randomUUID() };
    setBusy(true);
    try {
      const order = await callFunction<{ order_id: string; status: string; checkout_url: string | null }>('create-vote-order', {
        device_id: device, idempotency_key: attempt.current.key, nomination_id: n.id, votes, operator: method,
        phone: method === 'card' ? undefined : digits, terms_accepted: true
      });
      location.href = order.status === 'pending' && order.checkout_url ? order.checkout_url : `/mes-votes?commande=${order.order_id}`;
    } catch (err) {
      // Le prestataire n'a pas répondu ou le réseau a coupé : la même commande sera reprise
      if (!['RESEAU', 'PAIEMENT_INDISPONIBLE', 'ERREUR_INTERNE'].includes((err as ApiError).code)) attempt.current.what = '';
      setErrors({ form: (err as Error).message });
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="voteTitle" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" ref={modal} tabIndex={-1}>
        <button type="button" className="modal__close" aria-label="Fermer" onClick={onClose}>×</button>
        <form className="vote-form" noValidate onSubmit={submit}>
          <div className="modal__nominee">
            <Photo n={n} sizes="64px" eager />
            <div><h3 id="voteTitle">Voter pour {n.name}</h3><Pseudo n={n} /><p>{categories.find((c) => c.slug === n.category)?.name}, code {n.code}</p></div>
          </div>
          <fieldset className="modal__section">
            <legend className="modal__label">Nombre de voix {pricing.unitPrice && <span className="muted">{fcfa(pricing.unitPrice)} la voix</span>}</legend>
            <div className="packs-grid">
              {pricing.packs.map((p) => (
                <button type="button" key={p.votes} className={`pack-btn ${p.votes === votes ? 'active' : ''}`} aria-pressed={p.votes === votes} onClick={() => setText(String(p.votes))}>
                  <strong>{formatNumber(p.votes)}</strong><span>{formatNumber(p.price)} F</span>
                </button>
              ))}
            </div>
            {pricing.unitPrice && (
              <div className="custom-qty">
                <label htmlFor="customVotes">Autre nombre</label>
                <div className="stepper">
                  <button type="button" aria-label="Une voix de moins" onClick={() => setText(String(Math.max(pricing.min, votes - 1)))}>−</button>
                  <input type="number" id="customVotes" min={pricing.min} max={pricing.max} inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => setText(String(votes))} />
                  <button type="button" aria-label="Une voix de plus" onClick={() => setText(String(Math.min(pricing.max, votes + 1)))}>+</button>
                </div>
              </div>
            )}
            {edition.showResults && <Impact n={n} votes={votes} />}
          </fieldset>
          {options && !options.open ? (
            <p className="notice" role="status">Le paiement n&apos;est pas encore ouvert. Revenez bientôt pour soutenir {n.name}.</p>
          ) : (
            <>
              {options?.methods.length === 1 ? (
                <div className="modal__section">
                  <p className="modal__label">Moyen de paiement</p>
                  <p className="pm-only"><span className={`pm-dot pm-dot--${METHODS[method]?.dot}`} />{methodLabel(method)}</p>
                </div>
              ) : <fieldset className="modal__section" disabled={!options}>
                <legend className="modal__label">Moyen de paiement</legend>
                <div className="payment-methods">
                  {(options?.methods ?? []).map((m) => (
                    <button type="button" key={m} className={`pm-card ${m === method ? 'active' : ''}`} aria-pressed={m === method} onClick={() => setMethod(m)}>
                      <span className={`pm-dot pm-dot--${METHODS[m]?.dot}`} />{METHODS[m]?.label ?? m}
                    </button>
                  ))}
                  {!options && !errors.form && <p className="muted">Chargement du paiement…</p>}
                </div>
              </fieldset>}
              {method !== 'card' && (
                <div className="modal__section">
                  <label htmlFor="voterPhone" className="modal__label">{method === 'orange_money' ? 'Votre numéro Orange Money' : 'Numéro du compte à débiter'}</label>
                  <div className="phone-input">
                    <span className="phone-input__prefix">+223</span>
                    <input type="tel" id="voterPhone" inputMode="numeric" autoComplete="tel-national" placeholder="70 00 00 00" value={phone}
                      aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'phoneError' : undefined}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, '').replace(/^223(?=\d{8})/, '').slice(0, 8).replace(/(\d{2})(?=\d)/g, '$1 '));
                        setErrors((x) => ({ ...x, phone: undefined }));
                      }} />
                  </div>
                  {method === 'orange_money' && <p className="muted">Vous paierez sur la page d&apos;Orange Money, avec un code temporaire obtenu sur votre téléphone.</p>}
                  {errors.phone && <p className="field-error" id="phoneError">{errors.phone}</p>}
                </div>
              )}
              <label className="terms">
                <input type="checkbox" id="voteTerms" checked={terms} aria-invalid={Boolean(errors.terms)} aria-describedby={errors.terms ? 'termsError' : undefined}
                  onChange={(e) => { setTerms(e.target.checked); setErrors((x) => ({ ...x, terms: undefined })); }} />
                <span>J&apos;accepte les <Link href="/conditions" target="_blank">conditions de vote</Link>.</span>
              </label>
              {errors.terms && <p className="field-error" id="termsError">{errors.terms}</p>}
              {errors.form && <p className="notice notice--error" role="alert">{errors.form}</p>}
              <button type="submit" className="btn btn--gold btn--full btn--lg vote-form__pay" disabled={busy || amount === null}>
                {busy ? 'Ouverture du paiement…' : !options && errors.form ? 'Réessayer' : `Payer ${fcfa(amount ?? 0)}`}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
