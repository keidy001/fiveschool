import type { Metadata } from 'next';
import { Candidates } from '@/components/admin/candidates';
export const metadata: Metadata = { title: 'Candidats' };
export default function Page() { return <Candidates />; }
