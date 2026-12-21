// Parcours complet en local, avec un faux serveur PayDunya : aucun argent, aucune vraie clé.
// Mode d'emploi : docs/backend.md
import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const { API_URL = "http://127.0.0.1:54321", ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) throw new Error("Ce test ne tourne qu'en local.");
const MASTER = "cle-factice-locale", SECRET = "secret-factice-local", ED = "five-school-2026";

let ko = 0;
const ok = (cond, label, detail = "") => { console.log(`${cond ? "ok  " : "KO  "} ${label}${cond ? "" : "  -> " + JSON.stringify(detail)}`); if (!cond) ko++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await wait(25); } return null; };

// --- Faux PayDunya ---
const invoices = new Map();
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => b += c).on("end", () => {
    const send = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    if (req.url.endsWith("/create")) {
      const token = "test_" + randomUUID().slice(0, 12), body = JSON.parse(b);
      invoices.set(token, { ...body, status: "pending", mode: "test" });
      return send({ response_code: "00", response_text: "http://localhost:4199/payer/" + token, token });
    }
    const token = req.url.split("/").pop(), i = invoices.get(token);
    send(i ? { response_code: "00", status: i.status, mode: i.mode, custom_data: i.custom_data, invoice: { token, total_amount: i.invoice.total_amount } } : { response_code: "404" });
  });
}).listen(4199, "0.0.0.0");

const fn = (name, body, headers = {}) => fetch(`${API_URL}/functions/v1/${name}`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON_KEY, ...headers }, body: JSON.stringify(body) });
const hook = (token, status = "completed", hash = createHash("sha512").update(MASTER).digest("hex")) =>
  fetch(`${API_URL}/functions/v1/payment-webhook/paydunya`, { method: "POST", body: new URLSearchParams({ "data[hash]": hash, "data[status]": status, "data[invoice][token]": token, "data[invoice][total_amount]": "999999" }) });

const visitor = createClient(API_URL, ANON_KEY), pirate = createClient(API_URL, ANON_KEY), admin = createClient(API_URL, SERVICE_ROLE_KEY);
const { data: cards, error } = await visitor.from("nominee_cards").select("id, code, total_votes").eq("edition_slug", ED).order("code");
if (error || !cards?.length) throw new Error("Catalogue absent : " + error?.message);
const nominee = cards[0].id;
const total = async () => (await visitor.from("nominee_cards").select("total_votes").eq("id", nominee).single()).data.total_votes;
const start = await total();

const got = [];
const join = (client, topic, event, sink) => new Promise((res) => {
  const ch = client.channel(topic, { config: { private: true } });
  if (sink) ch.on("broadcast", { event }, (m) => sink.push({ ...m.payload, at: Date.now() }));
  ch.subscribe((s, e) => { if (s !== "CLOSED") res({ s, ch, e: e?.message }); });
});
await visitor.realtime.setAuth(); await pirate.realtime.setAuth();
const live = await join(visitor, "resultats:" + ED, "total", got);
ok(live.s === "SUBSCRIBED", "un visiteur suit les résultats en direct", live);

const paid = [];
const buy = async (votes = 25, extra = {}) => {
  const o = { device_id: randomUUID(), idempotency_key: randomUUID(), nomination_id: nominee, votes, operator: "orange_money", phone: "7" + String(Math.random()).slice(2, 9), terms_accepted: true, ...extra };
  const r = await fn("create-vote-order", o); const j = await r.json();
  return { ...j, http: r.status, o, token: j.checkout_url?.split("/").pop() };
};

// 1. Prix et double clic
const a = await buy(25, { amount: 1, price: 1 });
ok(a.http === 200 && a.amount === 5000, "le montant envoyé par le navigateur est ignoré", a);
ok(invoices.get(a.token)?.invoice.total_amount === 5000, "PayDunya reçoit 5 000 FCFA");
const key = { device_id: randomUUID(), idempotency_key: randomUUID(), phone: "76000001" };
const [d1, d2] = await Promise.all([buy(25, key), buy(25, key)]);
ok(d1.order_id && d1.order_id === d2.order_id && d1.checkout_url === d2.checkout_url, "double clic : une commande, une facture", [d1, d2]);

// 2. Fausses notifications
ok((await hook(a.token, "completed", "0".repeat(128))).status === 401, "notification à fausse empreinte refusée");
await hook(a.token);
ok(await total() === start, "empreinte juste mais facture non payée : aucune voix");
invoices.get(a.token).mode = "live"; invoices.get(a.token).status = "completed";
await hook(a.token);
ok(await total() === start, "facture d'un autre mode : aucune voix");
invoices.get(a.token).mode = "test";

// 3. Vrai paiement, notification reçue 5 fois en même temps
const mine = []; const chA = await join(visitor, "commande:" + a.order_id, "statut", mine);
ok(chA.s === "SUBSCRIBED", "l'acheteur suit sa commande", chA);
got.length = 0; const t0 = Date.now();
const codes = await Promise.all(Array.from({ length: 5 }, () => hook(a.token).then((r) => r.status)));
paid.push(a.order_id);
ok(codes.every((c) => c === 200), "5 notifications acceptées", codes);
ok(await total() === start + 25, "5 notifications : 25 voix, une seule fois", await total());
const msg = await until(() => got.find((m) => m.nomination_id === nominee));
ok(msg?.total_votes === start + 25 && msg?.delta === 25, "le nouveau total arrive en direct", got);
ok(await until(() => mine.find((m) => m.status === "paid")), "la commande passe à « payée » en direct", mine);
await wait(500); ok(got.length === 1, "un seul message de total", got);
console.log(`     délai notification -> écran : ${msg ? msg.at - t0 : "?"} ms`);

// 4. Montant payé inférieur
const b = await buy(50); Object.assign(invoices.get(b.token), { status: "completed" }); invoices.get(b.token).invoice.total_amount = 200;
await hook(b.token); ok(await total() === start + 25, "paiement partiel : aucune voix");
ok((await (await fn("order-status", { order_id: b.order_id, device_id: b.o.device_id })).json()).a_verifier === true, "paiement partiel : dossier signalé");

// 5. Notification perdue
const c = await buy(5); invoices.get(c.token).status = "completed"; paid.push(c.order_id);
ok((await fn("order-status", { order_id: c.order_id, device_id: randomUUID() })).status === 404, "commande d'un autre appareil invisible");
const sc = await (await fn("order-status", { order_id: c.order_id, device_id: c.o.device_id })).json();
ok(sc.status === "paid" && await total() === start + 30, "notification perdue : rattrapée au retour de l'acheteur", sc);
const e = await buy(5); invoices.get(e.token).status = "completed"; paid.push(e.order_id);
ok((await fn("reconcile-payments", {}, { "x-reconcile-secret": "faux" })).status === 401, "tâche planifiée fermée sans secret");
await fn("reconcile-payments", {}, { "x-reconcile-secret": SECRET });
ok(await total() === start + 35, "notification perdue : rattrapée par la tâche planifiée", await total());

// 6. Entrées et accès refusés
ok((await buy(5, { operator: "wave" })).error === "METHODE_INDISPONIBLE", "Wave refusé tant qu'aucun canal Mali n'existe");
ok((await buy(5, { phone: "12" })).error === "TELEPHONE_INVALIDE", "numéro invalide refusé");
ok((await buy(1.5)).error === "NOMBRE_DE_VOIX_INVALIDE", "nombre de voix non entier refusé");
ok((await buy(5, { terms_accepted: false })).error === "CGV_NON_ACCEPTEES", "conditions non acceptées : refus");
ok(!!(await visitor.from("orders").select("*")).error, "commandes illisibles pour un visiteur");
ok(!!(await visitor.rpc("settle_payment", { p_provider: "paydunya", p_provider_ref: b.token, p_status: "completed", p_amount: 10000, p_order_id: b.order_id })).error, "règlement direct refusé");
const own = await visitor.rpc("my_vote_orders", { p_device_id: a.o.device_id });
ok(own.data?.length === 1 && own.data[0].voix_creditees && !JSON.stringify(own.data).includes("+223"), "« Mes votes » : les siens, sans téléphone", own);

// 7. Un visiteur tente d'annoncer un faux score
got.length = 0; const p = await join(pirate, "resultats:" + ED);
await p.ch.send({ type: "broadcast", event: "total", payload: { nomination_id: nominee, total_votes: 9999999 } });
const viaHttp = await fetch(`${API_URL}/realtime/v1/api/broadcast`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON_KEY }, body: JSON.stringify({ messages: [{ topic: "resultats:" + ED, event: "total", private: true, payload: { total_votes: 9999999 } }, { topic: "resultats:" + ED, event: "total", private: false, payload: { total_votes: 9999999 } }] }) });
await wait(1500); ok(got.length === 0, "faux score non diffusé", { got, http: viaHttp.status });

// Rangement : les voix de test sont remboursées, donc retirées du total
for (const id of paid) await admin.rpc("revoke_order", { p_order_id: id, p_outcome: "refunded", p_reason: "test local" });
ok(await total() === start, "remboursement : les voix sont retirées");
console.log(ko ? `\n${ko} échec(s)` : "\nTout est bon");
await visitor.removeAllChannels(); await pirate.removeAllChannels(); fake.close(); process.exit(ko ? 1 : 0);
