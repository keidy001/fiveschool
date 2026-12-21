import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DemoPayment } from '@/components/demo-payment';
import { SUPABASE_URL } from '@/lib/config';
export const metadata: Metadata = { title: 'Paiement de démonstration', robots: { index: false } };
export default function Page() {
  if (!SUPABASE_URL.startsWith('http://')) notFound(); // base locale uniquement
  return <DemoPayment />;
}
