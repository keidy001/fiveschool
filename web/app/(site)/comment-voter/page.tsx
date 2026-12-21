import type { Metadata } from 'next';
import Link from 'next/link';
import { How } from '@/components/how';
import { getCatalogue } from '@/lib/catalogue';
import { deadline, fcfa, formatNumber } from '@/lib/format';

export const metadata: Metadata = { title: 'Comment voter', description: 'Voter en trois étapes, et les réponses aux questions fréquentes.', alternates: { canonical: '/comment-voter' } };

export default async function Page() {
  const c = await getCatalogue();
  if (!c) return null;
  const { edition: e, pricing: p } = c;
  const end = deadline(e.closesAt);
  const contact = [e.contactPhone, e.contactEmail].filter(Boolean).join(' ou ');
  const faq: [string, React.ReactNode][] = [
    ['Combien coûte un vote ?', p.unitPrice ? `Chaque voix coûte ${fcfa(p.unitPrice)}. Vous pouvez en acheter de ${p.min} à ${formatNumber(p.max)} en une fois.` : 'Le prix de chaque pack est affiché avant le paiement.'],
    ['Puis-je voter plusieurs fois pour le même élève ?', `Oui, autant de fois que vous voulez jusqu'à la clôture, le ${end}.`],
    ['Quels moyens de paiement sont acceptés ?', 'Orange Money, avec un numéro malien.'],
    ['Quand mes voix apparaissent-elles ?', <>Dès que le paiement est confirmé. Suivez-les sur le <Link href="/classement">classement en direct</Link>, et retrouvez vos reçus dans <Link href="/mes-votes">Mes votes</Link>.</>],
    ["J'ai payé mais mes voix n'apparaissent pas", <>Ouvrez <Link href="/mes-votes">Mes votes</Link> dans le navigateur utilisé pour voter : le paiement est revérifié.{contact && ` Si rien ne change, contactez-nous au ${contact} avec la référence de votre reçu, qui commence par FS.`}</>]
  ];
  return (
    <>
      <section className="page-top"><div className="container"><h1>Comment voter</h1><p className="page-top__lead">Depuis Bamako ou les régions, jusqu&apos;au {end}.</p></div></section>
      <section className="section section--list"><div className="container"><How unitPrice={p.unitPrice} /><Link href="/candidats" className="btn btn--gold btn--lg how-cta">Choisir un candidat</Link></div></section>
      <section className="section section--alt" id="faq"><div className="container">
        <div className="heading"><h2>Questions fréquentes</h2></div>
        <div className="faq-list">{faq.map(([q, a], i) => <details className="faq-item" name="faq" key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div></section>
    </>
  );
}
