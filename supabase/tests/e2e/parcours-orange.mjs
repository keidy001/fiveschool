// Parcours Orange Money en local, avec un faux serveur Orange : aucun argent, aucune vraie clé.
// Mode d'emploi : docs/backend.md
import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const { API_URL = "http://127.0.0.1:54321", ANON_KEY, SERVICE_ROLE_KEY } = process.env;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) throw new Error("Ce test ne tourne qu'en local.");
const SECRET = "secret-factice-local", ED = "five-school-2026";
let ko = 0;
const ok = (cond, label, detail = "") => { console.log(`${cond ? "ok  " : "KO  "} ${label}${cond ? "" : "  -> " + JSON.stringify(detail)}`); if (!cond) ko++; };

// --- Faux Orange : refuse tout champ manquant, numéro de commande déjà vu ou jeton d'accès périmé ---
const bills = new Map(), seen = new Set(); let bearer = "", logins = 0, down = false;
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => b += c).on("end", () => {
    const send = (code, o) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url === "/oauth/v3/token") {
      if (req.headers.authorization !== "Basic " + btoa("id-factice:secret-factice") || b !== "grant_type=client_credentials") return send(401, {});
      logins++; bearer = randomBytes(8).toString("hex");
      return send(200, { token_type: "Bearer", access_token: bearer, expires_in: "3600" });
    }
    if (req.headers.authorization !== "Bearer " + bearer) return send(401, { message: "jeton périmé" });
    if (down) return send(503, {});
    const d = JSON.parse(b);
    if (req.url === "/orange-money-webpay/dev/v1/webpayment") {
      const missing = ["merchant_key", "currency", "order_id", "amount", "return_url", "cancel_url", "notif_url", "lang"].filter((k) => !d[k]);
      if (missing.length || d.currency !== "OUV" || d.order_id.length > 30 || seen.has(d.order_id)) return send(400, { missing, d });
      seen.add(d.order_id);
      const pay = randomBytes(32).toString("hex"), notif = randomBytes(16).toString("hex");
      bills.set(pay, { ...d, notif, status: "INITIATED" });
      return send(201, { status: 201, message: "OK", pay_token: pay, payment_url: "http://localhost:4199/payment/pay_token/" + pay, notif_token: notif });
    }
    if (req.url === "/orange-money-webpay/dev/v1/transactionstatus") {
      const i = bills.get(d.pay_token);
      return i && i.order_id === d.order_id && i.amount === d.amount ? send(200, { status: i.status, order_id: i.answer ?? i.order_id, txnid: "MP261221.1341.A00073" }) : send(404, {});
    }
    send(404, {});
  });
}).listen(4199, "0.0.0.0");

const fn = (name, body, headers = {}) => fetch(`${API_URL}/functions/v1/${name}`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON_KEY, ...headers }, body: JSON.stringify(body) });
const hook = (notif_token, status = "SUCCESS") => fn("payment-webhook/orange-money", { status, notif_token, txnid: "MP1" });
const visitor = createClient(API_URL, ANON_KEY), admin = createClient(API_URL, SERVICE_ROLE_KEY);
const { data: cards } = await visitor.from("nominee_cards").select("id").eq("edition_slug", ED).order("code");
const nominee = cards[0].id, paid = [];
const total = async () => (await visitor.from("nominee_cards").select("total_votes").eq("id", nominee).single()).data.total_votes;
const buy = async (votes = 25, extra = {}) => {
  const o = { device_id: randomUUID(), idempotency_key: randomUUID(), nomination_id: nominee, votes, operator: "orange_money", phone: "7" + String(Math.random()).slice(2, 9), terms_accepted: true, ...extra };
  const j = await (await fn("create-vote-order", o)).json(), token = j.checkout_url?.split("/").pop();
  return { ...j, o, token, bill: bills.get(token) };
};
const status = async (x) => (await fn("order-status", { order_id: x.order_id, device_id: x.o.device_id })).json();
const start = await total();

const opts = await (await fn("payment-options", {})).json();
ok(opts.open && !opts.demo && opts.methods.join() === "orange_money", "seul Orange Money est proposé", opts);

const a = await buy();
ok(a.bill?.amount === 5000 && a.amount === 5000, "Orange reçoit 5 000, prix calculé par la base", a);
ok(a.bill?.order_id.startsWith(a.reference + "-") && a.bill.return_url.endsWith("commande=" + a.order_id), "commande et adresse de retour justes", a.bill);
ok(!JSON.stringify(a.bill).includes(a.o.phone), "le numéro de l'acheteur n'est pas envoyé à Orange");
ok((await hook("faux")).status === 401 && (await fn("payment-webhook/orange-money", {})).status === 401, "fausse notification refusée");
await hook(a.bill.notif);
ok(await total() === start, "notification « SUCCESS » sans paiement chez Orange : aucune voix");
a.bill.status = "SUCCESS"; a.bill.answer = "AUTRE"; await hook(a.bill.notif);
ok(await total() === start, "Orange répond pour une autre commande : aucune voix");
delete a.bill.answer; paid.push(a.order_id);
const codes = await Promise.all(Array.from({ length: 5 }, () => hook(a.bill.notif).then((r) => r.status)));
ok(codes.every((c) => c === 200) && await total() === start + 25, "5 notifications : 25 voix, une seule fois", codes);

const b = await buy(5); b.bill.status = "SUCCESS"; paid.push(b.order_id);
ok((await status(b)).status === "paid" && await total() === start + 30, "notification perdue : rattrapée au retour de l'acheteur");
const c = await buy(5); c.bill.status = "SUCCESS"; paid.push(c.order_id); bearer = "revoque";
await fn("reconcile-payments", {}, { "x-reconcile-secret": SECRET });
ok(await total() === start + 35, "tâche planifiée : rattrapée, même après révocation du jeton d'accès", await total());
for (const [om, ours] of [["PENDING", "pending"], ["EXPIRED", "cancelled"], ["FAILED", "failed"]]) {
  const x = await buy(5); x.bill.status = om; const s = await status(x);
  ok(s.status === ours, `${om} chez Orange -> ${ours}`, s);
}
ok(await total() === start + 35, "aucune voix pour un paiement en cours, expiré ou refusé");

const key = { device_id: randomUUID(), idempotency_key: randomUUID(), phone: "76000001" };
down = true; const d1 = await buy(5, key); down = false; const d2 = await buy(5, key);
ok(d1.error === "PAIEMENT_INDISPONIBLE" && d2.checkout_url, "Orange en panne : message clair, puis reprise de la même commande", [d1, d2]);
const [e1, e2] = await Promise.all([1, 2].map(() => buy(5, { ...key, idempotency_key: key.idempotency_key })));
ok(e1.order_id === d2.order_id && e1.checkout_url === e2.checkout_url, "double clic : une seule commande");
ok((await buy(5, { operator: "card" })).error === "METHODE_INDISPONIBLE", "carte refusée");
ok(!!(await visitor.from("payments").select("notif_hash")).error, "empreintes illisibles pour un visiteur");
console.log(`     connexions à Orange : ${logins}`);

for (const id of paid) await admin.rpc("revoke_order", { p_order_id: id, p_outcome: "refunded", p_reason: "test local" });
ok(await total() === start, "voix de test retirées");
// Commandes restées ouvertes : sinon la tâche planifiée les relirait pendant 25 heures
const { data: open } = await admin.from("payments").select("order_id, provider_ref").eq("provider", "orange-money").eq("status", "pending");
for (const p of open.filter((x) => bills.has(x.provider_ref))) await admin.rpc("settle_payment", { p_provider: "orange-money", p_provider_ref: p.provider_ref, p_status: "cancelled", p_amount: null, p_order_id: p.order_id });
console.log(ko ? `\n${ko} échec(s)` : "\nTout est bon");
fake.close(); process.exit(ko ? 1 : 0);
