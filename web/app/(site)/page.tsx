import Link from 'next/link';
import { Clock, Leaders, Stories, Ticker } from '@/components/home';
import { How } from '@/components/how';
import { getCatalogue } from '@/lib/catalogue';

export default async function Home() {
  const c = await getCatalogue();
  if (!c?.nominees.length) return null;
  return (
    <>
      <section className="home">
        <picture className="home__stage" aria-hidden="true">
          <source media="(max-width: 800px)" srcSet="/assets/hero-gala-800.webp" />
          <img src="/assets/hero-gala-1376.webp" alt="" width={1376} height={768} fetchPriority="high" />
        </picture>
        <div className="container home__grid">
          <div className="home__intro">
            <h1 className="home__title">Faites gagner les talents de votre école</h1>
            <p className="home__lead">Danse, rap, slam, chant, humour : soutenez les élèves du Mali en lice pour FIVE SCHOOL {c.edition.number}.</p>
          </div>
          <Stories />
          <div className="home__side">
            <Clock />
            <div className="home__ctas">
              <Link href="/candidats" className="btn btn--gold btn--lg">Choisir un candidat</Link>
              <Link href="/classement" className="btn btn--outline btn--lg">Voir le classement</Link>
            </div>
          </div>
        </div>
      </section>
      <Ticker />
      <Leaders />
      <section className="section section--alt">
        <div className="container">
          <div className="heading"><h2>Voter prend moins d&apos;une minute</h2></div>
          <How unitPrice={c.pricing.unitPrice} />
        </div>
      </section>
      <section className="section">
        <div className="container about">
          <div className="heading">
            <h2>Un concours entre établissements</h2>
            <p>FIVE SCHOOL réunit les lycéens et collégiens du Mali autour de {c.categories.length} disciplines artistiques.</p>
          </div>
          {c.sponsors.length > 0 && (
            <div className="partners">
              <h3>Partenaires</h3>
              <ul>
                {c.sponsors.map((s) => (
                  <li key={s.name}><strong>{s.url ? <a href={s.url} rel="noopener" target="_blank">{s.name}</a> : s.name}</strong>{s.tier && <span>{s.tier}</span>}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
