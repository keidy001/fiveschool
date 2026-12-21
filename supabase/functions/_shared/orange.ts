// Client Orange Money Web Payment, contrat marchand direct avec Orange Money Mali.
// Offre : https://developer.orange.com/apis/om-webpay (la référence technique demande un compte).
// L'acheteur saisit son numéro et son code temporaire sur la page d'Orange, jamais sur notre site.
import { db, env } from "./http.ts";
import type { Provider, Verified } from "./provider.ts";

const mode = () => {
  const m = env("ORANGE_MODE");
  if (m !== "test" && m !== "live") throw new Error("ORANGE_MODE doit valoir test ou live");
  return m;
};
// Adresse remplaçable en mode test seulement : jamais en production.
const host = () => (mode() === "test" && Deno.env.get("ORANGE_TEST_URL")) || "https://api.orange.com";
const api = () => `${host()}/orange-money-webpay/${mode() === "live" ? "ml" : "dev"}/v1`;
// OUV : monnaie fictive du bac à sable.
const currency = () => mode() === "live" ? env("ORANGE_CURRENCY") : "OUV";

const sha256 = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join("");

let access = { token: "", until: 0 };
async function accessToken(): Promise<string> {
  if (access.token && Date.now() < access.until) return access.token;
  const res = await fetch(`${host()}/oauth/v3/token`, {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(`${env("ORANGE_CLIENT_ID")}:${env("ORANGE_CLIENT_SECRET")}`),
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept": "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Orange, connexion : HTTP ${res.status}`);
  const d = await res.json();
  if (typeof d.access_token !== "string") throw new Error("Orange, connexion : réponse inattendue");
  access = { token: d.access_token, until: Date.now() + (Number(d.expires_in) - 60 || 0) * 1000 };
  return access.token;
}

async function call(path: string, body: unknown, retry = true): Promise<Record<string, any>> {
  const res = await fetch(api() + path, {
    method: "POST",
    headers: { "Authorization": `Bearer ${await accessToken()}`, "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (res.status === 401 && retry) {
    await res.body?.cancel();
    access = { token: "", until: 0 }; // jeton révoqué avant son terme
    return call(path, body, false);
  }
  if (!res.ok) throw new Error(`Orange ${path} : HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return await res.json();
}

const STATUS: Record<string, string> = {
  INITIATED: "pending", PENDING: "pending", SUCCESS: "completed", FAILED: "failed", EXPIRED: "cancelled",
};

export const orange: Provider = {
  name: "orange-money",
  channels: { orange_money: { channel: "webpay", method: "mobile_money" } },

  async createInvoice(o) {
    const back = `${env("SITE_URL").replace(/\/$/, "")}/mes-votes?commande=${o.orderId}`;
    // Suffixe : si une première demande s'est perdue en route, la suivante garde un numéro unique chez Orange.
    const providerOrderId = `${o.reference}-${crypto.randomUUID().slice(0, 6)}`;
    const d = await call("/webpayment", {
      merchant_key: env("ORANGE_MERCHANT_KEY"), currency: currency(), order_id: providerOrderId, amount: o.amount,
      return_url: back, cancel_url: back, notif_url: env("ORANGE_NOTIF_URL"), lang: "fr", reference: "FIVE SCHOOL",
    });
    if (!/^[\w-]{4,100}$/.test(String(d.pay_token)) || !/^https?:\/\//.test(String(d.payment_url)) || !d.notif_token) {
      throw new Error("Réponse Orange inattendue");
    }
    return { token: d.pay_token, url: d.payment_url, providerOrderId, notifHash: await sha256(String(d.notif_token)) };
  },

  /** Seule source de vérité. Orange ne renvoie pas le montant : il est fixé à la création, par nous,
   *  et la relecture se fait pour ce numéro, ce montant et cette facture ensemble. */
  async verifyInvoice(token): Promise<Verified> {
    const { data: p, error } = await db.from("payments").select("order_id, amount, provider_order_id")
      .eq("provider", "orange-money").eq("provider_ref", token).single();
    if (error) throw new Error(error.message);
    const d = await call("/transactionstatus", { order_id: p.provider_order_id, amount: p.amount, pay_token: token });
    if (d.order_id !== p.provider_order_id) throw new Error("Orange a renvoyé une autre commande");
    const status = STATUS[String(d.status).toUpperCase()];
    if (!status) throw new Error(`Statut Orange inconnu : ${d.status}`);
    return { status, amount: p.amount, orderId: p.order_id, raw: { status: d.status, txnid: d.txnid, mode: mode() } };
  },

  /** Corps : { status, notif_token, txnid }. Seul Orange connaît le notif_token de la facture. */
  async readNotification(body) {
    let d;
    try {
      d = JSON.parse(body);
    } catch {
      return null;
    }
    if (typeof d?.notif_token !== "string" || !d.notif_token) return null;
    const { data, error } = await db.from("payments").select("provider_ref")
      .eq("provider", "orange-money").eq("notif_hash", await sha256(d.notif_token)).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { token: data.provider_ref, status: String(d.status ?? "").toLowerCase().slice(0, 30) } : null;
  },
};
