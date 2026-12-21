import type { Metadata } from 'next';
import { Schools } from '@/components/admin/schools';
export const metadata: Metadata = { title: 'Établissements' };
export default function Page() { return <Schools />; }
