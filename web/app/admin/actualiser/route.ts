import { revalidatePath } from 'next/cache';
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/config';

/** Refait les pages publiques tout de suite après un changement. Réservé aux membres actifs de l'équipe. */
export async function POST(req: Request) {
  const authorization = req.headers.get('authorization') ?? '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return new Response(null, { status: 401 });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/est_equipe`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, authorization, 'content-type': 'application/json' }, body: '{}', cache: 'no-store'
  });
  if (!res.ok || (await res.json()) !== true) return new Response(null, { status: 403 });
  revalidatePath('/', 'layout');
  return new Response(null, { status: 204 });
}
