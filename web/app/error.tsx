'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="solo"><h1>La page n&apos;a pas pu s&apos;afficher</h1><p>Le service ne répond pas pour le moment. Vos votes déjà payés ne sont pas perdus.</p><button type="button" className="btn btn--gold" onClick={reset}>Réessayer</button></div>;
}
