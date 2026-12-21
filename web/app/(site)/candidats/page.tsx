import type { Metadata } from 'next';
import { Candidates } from '@/components/candidates';
export const metadata: Metadata = { title: 'Candidats', description: 'Tous les élèves en lice. Cherchez par nom, lycée ou code, puis votez.', alternates: { canonical: '/candidats' } };
export default function Page() { return <Candidates />; }
