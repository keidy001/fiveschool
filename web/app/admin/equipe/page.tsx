import type { Metadata } from 'next';
import { Team } from '@/components/admin/team';
export const metadata: Metadata = { title: 'Équipe' };
export default function Page() { return <Team />; }
