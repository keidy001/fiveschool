'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { myOrders, readTotals } from '@/lib/api';
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/config';
import { votePhase, type VotePhase } from '@/lib/format';
import type { Catalogue, MyOrder, Nominee } from '@/lib/types';
import { VoteDialog } from './vote-dialog';

type Gain = { qty: number; key: number };
type Live = Omit<Catalogue, 'readAt'> & {
  total: number;
  gains: Record<string, Gain>;
  phase: VotePhase;
  orders: MyOrder[];
  refreshOrders: () => Promise<void>;
  openVote: (id: string) => void;
};

const Context = createContext<Live | null>(null);
export const useLive = () => useContext(Context)!;

export function LiveProvider({ catalogue, children }: { catalogue: Catalogue; children: React.ReactNode }) {
  const { edition } = catalogue;
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [gains, setGains] = useState<Record<string, Gain>>({});
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(catalogue.readAt);
  const [orders, setOrders] = useState<MyOrder[]>([]);
  const [voteFor, setVoteFor] = useState<string | null>(null);

  // Dernières valeurs connues, lisibles hors du rendu
  const current = useRef<Record<string, number>>(Object.fromEntries(catalogue.nominees.map((n) => [n.id, n.votes])));

  useEffect(() => {
    if (!edition.showResults) return;
    const touched: Record<string, number> = {};
    const queue = new Map<string, number>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let offTimer: ReturnType<typeof setTimeout> | undefined;
    let stop = () => {};
    let gone = false;

    const flush = () => {
      timer = undefined;
      const changed = [...queue].filter(([id, v]) => id in current.current && current.current[id] !== v);
      queue.clear();
      if (!changed.length) return;
      const g: Record<string, Gain> = {};
      for (const [id, v] of changed) {
        const qty = v - current.current[id];
        if (qty > 0) g[id] = { qty, key: Date.now() };
        current.current[id] = v;
      }
      setTotals((t) => ({ ...t, ...Object.fromEntries(changed) }));
      setGains(g);
    };
    // Regrouper les messages évite de redessiner à chaque voix lors d'un pic
    const push = (id: string, total: number) => {
      queue.set(id, total);
      timer ??= setTimeout(flush, 250);
    };
    const online = (on: boolean) => {
      if (on) {
        clearTimeout(offTimer);
        offTimer = undefined;
        setOffline(false);
      } else offTimer ??= setTimeout(() => setOffline(true), 3000);
    };
    const resync = async () => {
      const asked = performance.now();
      try {
        for (const r of await readTotals(edition.slug)) {
          // Un message arrivé pendant la lecture est plus récent qu'elle
          if (r.total_votes !== null && !(touched[r.id] > asked)) push(r.id, r.total_votes);
        }
      } catch {
        online(false);
      }
    };

    import('@supabase/supabase-js').then(async ({ createClient }) => {
      if (gone) return;
      const client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, storageKey: 'direct' } });
      await client.realtime.setAuth();
      if (gone) return;
      client
        .channel(`resultats:${edition.slug}`, { config: { private: true } })
        .on('broadcast', { event: 'total' }, ({ payload }) => {
          touched[payload.nomination_id] = performance.now();
          push(payload.nomination_id, payload.total_votes);
        })
        .subscribe((state) => {
          if (gone) return;
          if (state === 'SUBSCRIBED') {
            online(true);
            resync();
          } else if (state !== 'CLOSED') online(false);
        });
      stop = () => void client.removeAllChannels();
    }).catch(() => online(false));

    const visible = () => document.visibilityState === 'visible' && resync();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', resync);
    return () => {
      gone = true;
      stop();
      clearTimeout(timer);
      clearTimeout(offTimer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', resync);
    };
  }, [edition.slug, edition.showResults]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);

  const refreshOrders = useCallback(async () => {
    try {
      setOrders(await myOrders());
    } catch {
      // « Mes votes » affiche alors la dernière liste connue
    }
  }, []);
  useEffect(() => void refreshOrders(), [refreshOrders]);

  const nominees = useMemo<Nominee[]>(
    () => catalogue.nominees.map((n) => (n.id in totals ? { ...n, votes: totals[n.id] } : n)),
    [catalogue.nominees, totals]
  );
  const phase = votePhase(edition, now);
  const value = useMemo<Live>(
    () => ({
      ...catalogue, nominees, gains, phase, orders, refreshOrders,
      total: nominees.reduce((s, n) => s + n.votes, 0),
      openVote: setVoteFor
    }),
    [catalogue, nominees, gains, phase, orders, refreshOrders]
  );
  const target = voteFor ? nominees.find((n) => n.id === voteFor) : null;

  return (
    <Context.Provider value={value}>
      <div inert={Boolean(target)}>{children}</div>
      {target && <VoteDialog key={target.id} nominee={target} onClose={() => setVoteFor(null)} />}
      {offline && <p className="live-status" role="status">Connexion perdue. Les totaux reprendront dès son retour.</p>}
    </Context.Provider>
  );
}
