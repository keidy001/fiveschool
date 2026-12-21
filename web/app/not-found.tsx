import Link from 'next/link';
export default function NotFound() {
  return <div className="solo"><h1>Page introuvable</h1><p>Ce lien ne mène nulle part, ou le candidat n&apos;est plus en lice.</p><Link href="/candidats" className="btn btn--gold">Voir les candidats</Link></div>;
}
