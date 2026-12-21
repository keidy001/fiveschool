import Link from 'next/link';
import { fcfa } from '@/lib/format';

export function How({ unitPrice }: { unitPrice: number | null }) {
  return (
    <ol className="how">
      <li><h3>Choisissez un élève</h3><p>Cherchez par nom, lycée ou code dans la <Link href="/candidats">liste des candidats</Link>.</p></li>
      <li><h3>Fixez le nombre de voix</h3><p>{unitPrice ? `Une voix coûte ${fcfa(unitPrice)}. ` : ''}Vous voyez tout de suite l&apos;effet de vos voix sur son rang.</p></li>
      <li><h3>Payez par Orange Money</h3><p>Sur la page d&apos;Orange Money, entrez le code temporaire obtenu sur votre téléphone. Votre reçu reste dans « Mes votes ».</p></li>
    </ol>
  );
}
