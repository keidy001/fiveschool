import type { Metadata } from 'next';
import { MyVotes } from '@/components/my-votes';
export const metadata: Metadata = { title: 'Mes votes', robots: { index: false } };
export default function Page() { return <MyVotes />; }
