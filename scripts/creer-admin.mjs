/**
 * Crée le premier super administrateur et affiche un lien pour choisir son mot de passe.
 *   node scripts/creer-admin.mjs adresse@exemple.org "Prénom Nom"
 * En ligne : définir SUPABASE_URL, SUPABASE_SECRET_KEY et SITE_URL avant de lancer.
 * En local : rien à définir, la pile Supabase démarrée est utilisée.
 * Le lien donne accès au compte : ne l'envoyez qu'à la personne concernée.
 */
import { execSync } from 'node:child_process';

const [email, name = '', role = 'super_admin'] = process.argv.slice(2);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? '') || !['super_admin', 'admin', 'content', 'finance'].includes(role)) {
  console.error('Usage : node scripts/creer-admin.mjs adresse@exemple.org "Prénom Nom" [super_admin|admin|content|finance]');
  process.exit(1);
}
let url = process.env.SUPABASE_URL;
let key = process.env.SUPABASE_SECRET_KEY;
if (!url) {
  const status = JSON.parse(execSync('npx --yes supabase@3.4.0 status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  url = status.API_URL;
  key = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
}
const site = (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const headers = { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('ey') ? { Authorization: `Bearer ${key}` } : {}) };
const post = async (path, body, extra = {}) => {
  const res = await fetch(url + path, { method: 'POST', headers: { ...headers, ...extra }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => null) };
};

const link = (type) => post('/auth/v1/admin/generate_link', { type, email, redirect_to: `${site}/admin/mot-de-passe` });
let made = await link('invite');
if (!made.ok) made = await link('recovery'); // le compte existe déjà
if (!made.ok) {
  console.error('Compte impossible à créer :', made.data?.msg ?? made.data?.message ?? 'erreur inconnue');
  process.exit(1);
}
const saved = await post('/rest/v1/admin_users?on_conflict=email', { email, full_name: name || null, role, user_id: made.data.id, is_active: true }, { Prefer: 'resolution=merge-duplicates' });
if (!saved.ok) {
  console.error("Compte créé, mais rôle non enregistré :", saved.data?.message);
  process.exit(1);
}
console.log(`${email} est ${role}. Lien à usage unique pour choisir le mot de passe :\n${made.data.action_link}`);
