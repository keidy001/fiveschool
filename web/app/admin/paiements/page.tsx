import type { Metadata } from 'next';
import { Payments } from '@/components/admin/payments';
export const metadata: Metadata = { title: 'Paiements' };
export default function Page() { return <Payments />; }
