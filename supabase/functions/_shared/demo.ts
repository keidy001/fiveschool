// Prestataire de démonstration : montre tout le parcours sans argent.
// Il n'existe que sur une base locale, dont l'adresse interne est en http.
// Un projet Supabase en ligne est toujours en https : il ne peut donc pas l'activer.
import { db, env } from "./http.ts";
import type { Provider } from "./provider.ts";

export const demoAllowed = () => env("SUPABASE_URL").startsWith("http://");

export const demo: Provider = {
  name: "demo-local",
  channels: {
    orange_money: { channel: "demo", method: "mobile_money" },
    moov_money: { channel: "demo", method: "mobile_money" },
    wave: { channel: "demo", method: "mobile_money" },
    sama_money: { channel: "demo", method: "mobile_money" },
    card: { channel: "demo", method: "card" },
  },
  createInvoice(o) {
    const token = "demo_" + crypto.randomUUID();
    const site = env("SITE_URL").replace(/\/$/, "");
    const q = new URLSearchParams({ facture: token, montant: String(o.amount), commande: o.orderId });
    return Promise.resolve({ token, url: `${site}/paiement-demo?${q}` });
  },
  async verifyInvoice(token) {
    const { data: p, error } = await db.from("payments").select("order_id, amount")
      .eq("provider", "demo-local").eq("provider_ref", token).single();
    if (error) throw new Error(error.message);
    const { data: e } = await db.from("payment_events").select("event_type")
      .eq("provider", "demo-local").eq("event_id", token).maybeSingle();
    return { status: e?.event_type ?? "pending", amount: p.amount, orderId: p.order_id, raw: { demo: true } };
  },
  readNotification: () => Promise.resolve(null),
};
