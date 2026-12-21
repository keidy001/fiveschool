import type { Metadata, Viewport } from 'next';
import { Archivo, Cinzel, Plus_Jakarta_Sans } from 'next/font/google';
import { SITE_URL } from '@/lib/config';
import './site.css';
import './complements.css';

const titre = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--police-titre' });
const marque = Cinzel({ subsets: ['latin'], weight: '800', variable: '--police-marque' });
const texte = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--police-texte' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'FIVE SCHOOL, le concours des talents scolaires', template: '%s | FIVE SCHOOL' },
  description: 'Votez pour les meilleurs élèves du Mali en danse, rap, slam, chant, humour et arts.',
  openGraph: { type: 'website', locale: 'fr_FR', siteName: 'FIVE SCHOOL', images: ['/assets/partage.jpg'] },
  twitter: { card: 'summary_large_image' }
};
export const viewport: Viewport = { themeColor: '#0a0a0c' };

// Appliqué avant l'affichage pour éviter un éclair du mauvais thème
const theme = `try{if(localStorage.getItem('fiveschool_theme')==='clair'){document.documentElement.dataset.theme='clair';document.querySelector('meta[name="theme-color"]')?.setAttribute('content','#f6f6f4')}}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${titre.variable} ${marque.variable} ${texte.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        {children}
      </body>
    </html>
  );
}
