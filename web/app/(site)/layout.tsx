import { Footer, Header, TabBar } from '@/components/chrome';
import { LiveProvider } from '@/components/live';
import { getCatalogue } from '@/lib/catalogue';

export const revalidate = 30;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const catalogue = await getCatalogue();
  if (!catalogue || !catalogue.nominees.length) {
    return (
      <main className="solo">
        <h1>FIVE SCHOOL arrive bientôt</h1>
        <p>Les candidats seront annoncés ici. Revenez dans quelques jours pour les découvrir et voter.</p>
      </main>
    );
  }
  return (
    <LiveProvider catalogue={catalogue}>
      <Header />
      <main>{children}</main>
      <Footer />
      <TabBar />
    </LiveProvider>
  );
}
