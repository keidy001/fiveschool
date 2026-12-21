import type { Metadata } from 'next';
import { Prose } from '@/components/prose';
import { getLegal } from '@/lib/catalogue';
export const metadata: Metadata = { title: 'Confidentialité', alternates: { canonical: '/confidentialite' } };
export default async function Page() {
  const doc = await getLegal('privacy');
  return (
    <>
      <section className="page-top"><div className="container"><h1>Confidentialité</h1>{doc && <p className="page-top__lead">Version {doc.version}, publiée le {new Date(doc.published_at).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'Africa/Bamako' })}.</p>}</div></section>
      <section className="section section--list"><div className="container">{doc ? <Prose text={doc.content_md} /> : <p>Ce texte sera publié avant l&apos;ouverture des votes.</p>}</div></section>
    </>
  );
}
