import type { Metadata } from 'next';
import { Board } from '@/components/board';
export const metadata: Metadata = { title: 'Classement en direct', description: 'Le classement des candidats, mis à jour à chaque vote.', alternates: { canonical: '/classement' } };
export default function Page() { return <Board />; }
