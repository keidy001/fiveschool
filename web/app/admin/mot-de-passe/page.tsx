import type { Metadata } from 'next';
import { NewPassword } from '@/components/admin/password';
export const metadata: Metadata = { title: 'Mot de passe' };
export default function Page() { return <NewPassword />; }
