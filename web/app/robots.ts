import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config';
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/mes-votes', '/paiement-demo'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
