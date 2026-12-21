// Fait bouger le classement de la base LOCALE, sans prestataire de paiement.
//   npm run votes:simuler                 30 votes au hasard
//   npm run votes:simuler -- 100          100 votes
//   npm run votes:simuler -- 5 103        5 votes pour le candidat 103
//   npm run votes:simuler -- annuler      retire toutes les voix simulées
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split(/\r?\n/).map((l) => /^(\w+)="?(.*?)"?$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]])
);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(env.API_URL ?? '')) throw new Error('Base locale introuvable. Lancez : npx supabase start');
const db = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const run = async (query) => { const { data, error } = await query; if (error) throw new Error(error.message); return data; };

const [first = '30', code] = process.argv.slice(2);
if (first === 'annuler') {
  let total = 0;
  for (;;) {
    const list = await run(db.from('payments').select('order_id').eq('provider', 'simulation').eq('status', 'succeeded').limit(500));
    if (!list.length) break;
    for (const p of list) await run(db.rpc('revoke_order', { p_order_id: p.order_id, p_outcome: 'refunded', p_reason: 'simulation' }));
    total += list.length;
  }
  console.log(`${total} votes simulés retirés.`);
} else {
  const count = Number(first);
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new Error('Donnez un nombre de votes entre 1 et 1000.');
  let q = db.from('nominee_cards').select('id, code, name').eq('edition_slug', 'five-school-2026');
  if (code) q = q.eq('code', code);
  const nominees = await run(q);
  if (!nominees.length) throw new Error('Candidat introuvable.');
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  for (let i = 0; i < count; i++) {
    const n = pick(nominees);
    const votes = pick([5, 5, 10, 25, 25, 50, 250]);
    const o = await run(db.rpc('create_vote_order', {
      p_device_id: randomUUID(), p_idempotency_key: randomUUID(), p_nomination_id: n.id, p_votes: votes,
      p_method: 'mobile_money', p_operator: 'simulation', p_phone: `+2239${String(Math.random()).slice(2, 9).padEnd(7, '0')}`,
      p_email: null, p_terms_accepted: true, p_provider: 'simulation'
    }));
    const ref = `sim_${o.order_id}`;
    await run(db.rpc('attach_checkout', { p_payment_id: o.payment_id, p_provider_ref: ref, p_checkout_url: 'http://localhost/simulation' }));
    await run(db.rpc('settle_payment', { p_provider: 'simulation', p_provider_ref: ref, p_status: 'completed', p_amount: o.amount, p_order_id: o.order_id }));
    console.log(`+${votes} voix  ${n.code}  ${n.name}`);
    if (i < count - 1) await new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
  }
}
process.exit(0);
