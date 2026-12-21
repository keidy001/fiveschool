import type { MetadataRoute } from 'next';
import { getCatalogue } from '@/lib/catalogue';
import { SITE_URL } from '@/lib/config';
export const revalidate = 3600;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const c = await getCatalogue();
  const paths = ['', '/candidats', '/classement', '/comment-voter', '/conditions', '/confidentialite', ...(c?.nominees ?? []).map((n) => `/candidats/${n.slug}`)];
  return paths.map((p) => ({ url: SITE_URL + p }));
}
