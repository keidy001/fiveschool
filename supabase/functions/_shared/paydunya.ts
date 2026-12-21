// Client PayDunya. Doc : https://developers.paydunya.com/doc/FR/http_json
import { env, sameSecret, sha512 } from "./http.ts";
import type { Provider, Verified } from "./provider.ts";

/** Moyens de paiement du site -> canal PayDunya. Wave et Sama Money : aucun canal Mali dans la doc. */
const CHANNELS: Provider["channels"] = {
  orange_money: { channel: "orange-money-mali", method: "mobile_money" },
  moov_money: { channel: "moov-ml", method: "mobile_money" },
  card: { channel: "card", method: "card" },
};

const mode = () => {
  const m = env("PAYDUNYA_MODE");
  if (m !== "test" && m !== "live") throw new Error("PAYDUNYA_MODE doit valoir test ou live");
  return m;
};

function base(): string {
  if (mode() === "live") return "https://app.paydunya.com/api/v1";
  // Adresse remplaçable en mode test seulement : jamais en production.
  return Deno.env.get("PAYDUNYA_TEST_URL") || "https://app.paydunya.com/sandbox-api/v1";
}

async function call(path: string, body?: unknown): Promise<Record<string, any>> {
  const res = await fetch(base() + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "PAYDUNYA-MASTER-KEY": env("PAYDUNYA_MASTER_KEY"),
      "PAYDUNYA-PRIVATE-KEY": env("PAYDUNYA_PRIVATE_KEY"),
      "PAYDUNYA-TOKEN": env("PAYDUNYA_TOKEN"),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`PayDunya HTTP ${res.status}`);
  const data = await res.json();
  if (data?.response_code !== "00") throw new Error(`PayDunya code ${data?.response_code}`);
  return data;
}

async function createInvoice(o: {
  orderId: string; reference: string; amount: number; description: string; channel: string; phone: string | null;
}): Promise<{ token: string; url: string }> {
  const site = env("SITE_URL").replace(/\/$/, "");
  const back = `${site}/mes-votes?commande=${o.orderId}`;
  const data = await call("/checkout-invoice/create", {
    invoice: {
      total_amount: o.amount,
      description: o.description,
      ...(o.phone ? { customer: { phone: o.phone.replace("+223", "") } } : {}),
      channels: [o.channel],
    },
    store: { name: "FIVE SCHOOL", website_url: site },
    custom_data: { order_id: o.orderId, reference: o.reference },
    actions: { callback_url: env("PAYDUNYA_CALLBACK_URL"), return_url: back, cancel_url: back },
  });
  if (typeof data.token !== "string" || !/^https?:\/\//.test(String(data.response_text))) {
    throw new Error("Réponse PayDunya inattendue");
  }
  return { token: data.token, url: data.response_text };
}

/** Seule source de vérité : l'état lu directement chez PayDunya avec nos clés. */
async function verifyInvoice(token: string): Promise<Verified> {
  const d = await call(`/checkout-invoice/confirm/${encodeURIComponent(token)}`);
  if (d.invoice?.token && d.invoice.token !== token) throw new Error("PayDunya a renvoyé une autre facture");
  // Une facture de test ne doit jamais créditer une voix en production.
  if (d.mode !== mode()) throw new Error(`Mode PayDunya inattendu : ${d.mode}`);
  const amount = Number(d.invoice?.total_amount);
  return {
    status: String(d.status ?? "").toLowerCase(),
    amount: Number.isInteger(amount) ? amount : null,
    orderId: d.custom_data?.order_id ?? null,
    // On ne garde ni nom, ni téléphone, ni e-mail du payeur.
    raw: { status: d.status, mode: d.mode, amount: d.invoice?.total_amount, fail_reason: d.fail_reason, receipt_url: d.receipt_url },
  };
}

/** Empreinte jointe aux notifications : SHA-512 de la clé principale. */
async function validHash(hash: string): Promise<boolean> {
  return await sameSecret(hash.toLowerCase(), await sha512(env("PAYDUNYA_MASTER_KEY")));
}

async function readNotification(body: string) {
  const form = new URLSearchParams(body);
  const hash = form.get("data[hash]") ?? "";
  if (!hash || !(await validHash(hash))) return null;
  return {
    token: form.get("data[invoice][token]") ?? form.get("data[token]") ?? "",
    status: (form.get("data[status]") ?? "").slice(0, 30),
  };
}

export const paydunya: Provider = { name: "paydunya", channels: CHANNELS, createInvoice, verifyInvoice, readNotification };
