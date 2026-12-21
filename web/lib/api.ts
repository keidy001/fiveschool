import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { MyOrder } from './types';

const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };

/** Erreur dont le message peut être montré tel quel. */
export class ApiError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

export async function callFunction<T>(name: string, body: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: token ? { ...headers, Authorization: `Bearer ${token}` } : headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000)
    });
  } catch {
    throw new ApiError('La connexion a échoué. Vérifiez votre réseau et réessayez.', 'RESEAU');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.message ?? 'Une erreur est survenue. Réessayez.', data?.error ?? 'ERREUR');
  return data as T;
}

export async function readTotals(edition: string): Promise<{ id: string; total_votes: number | null }[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/nominee_cards?edition_slug=eq.${encodeURIComponent(edition)}&select=id,total_votes`,
    { headers, cache: 'no-store', signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

const DEVICE = 'fiveschool_appareil';
/** Identifiant aléatoire du navigateur : c'est lui qui donne accès à « Mes votes ». */
export function deviceId(create: boolean): string | null {
  try {
    let id = localStorage.getItem(DEVICE);
    if (!id && create) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE, id);
    }
    return id;
  } catch {
    return null;
  }
}

export async function myOrders(): Promise<MyOrder[]> {
  const device = deviceId(false);
  if (!device) return [];
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/my_vote_orders`, {
    method: 'POST', headers, body: JSON.stringify({ p_device_id: device }), signal: AbortSignal.timeout(10_000)
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}
