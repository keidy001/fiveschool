import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Profile } from '@/components/profile';
import { getCatalogue } from '@/lib/catalogue';

type Props = { params: Promise<{ slug: string }> };
export const generateStaticParams = async () => ((await getCatalogue())?.nominees ?? []).map((n) => ({ slug: n.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCatalogue();
  const n = c?.nominees.find((x) => x.slug === slug);
  if (!n) return { title: 'Candidat introuvable' };
  const title = `Votez pour ${n.name}${n.nickname && `, « ${n.nickname} »`}`;
  const description = `${c!.categories.find((x) => x.slug === n.category)?.name}${n.school ? `, ${n.school}` : ''}. Code de vote ${n.code}.`;
  // WhatsApp lit mal le WebP : chaque photo a aussi une version JPEG de partage
  const image = n.image?.endsWith('-960.webp') ? n.image.replace(/^assets\//, '/assets/').replace(/-960\.webp$/, '-og.jpg') : '/assets/partage.jpg';
  return { title, description, alternates: { canonical: `/candidats/${slug}` }, openGraph: { title, description, url: `/candidats/${slug}`, images: [{ url: image, width: 1200, height: 630, alt: n.name }] } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!(await getCatalogue())?.nominees.some((n) => n.slug === slug)) notFound();
  return <Profile slug={slug} />;
}
