// Prestataire de paiement : interchangeable. Tant que PAYMENT_PROVIDER est vide, aucun paiement ne s'ouvre.
// Pour en ajouter un : écrire un fichier comme paydunya.ts, puis l'inscrire dans PROVIDERS.
import { PublicError } from "./http.ts";
import { demo, demoAllowed } from "./demo.ts";
import { orange } from "./orange.ts";
import { paydunya } from "./paydunya.ts";

export type Verified = { status: string; amount: number | null; orderId: string | null; raw: Record<string, unknown> };

export interface Provider {
  name: string;
  /** Moyens de paiement du site -> canal chez le prestataire. */
  channels: Record<string, { channel: string; method: "mobile_money" | "card" }>;
  /** providerOrderId et notifHash : pour les prestataires qui en ont besoin à la relecture. */
  createInvoice(o: {
    orderId: string; reference: string; amount: number; description: string; channel: string; phone: string | null;
  }): Promise<{ token: string; url: string; providerOrderId?: string; notifHash?: string }>;
  /** Relit l'état chez le prestataire. status : pending, completed, failed ou cancelled. */
  verifyInvoice(token: string): Promise<Verified>;
  /** Authentifie une notification ; null si elle est refusée. */
  readNotification(body: string, headers: Headers): Promise<{ token: string; status: string } | null>;
}

const PROVIDERS: Record<string, Provider> = { "orange-money": orange, paydunya, ...(demoAllowed() ? { "demo-local": demo } : {}) };

export function providerByName(name: string): Provider | null {
  return Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : null;
}

/** Prestataire des nouvelles commandes. */
export function activeProvider(): Provider {
  const name = Deno.env.get("PAYMENT_PROVIDER") ?? "";
  if (!name) throw new PublicError("PAIEMENT_FERME");
  const provider = providerByName(name);
  if (!provider) throw new Error(`Prestataire inconnu : ${name}`);
  return provider;
}

/** Moyens couverts par le prestataire et, si PAYMENT_METHODS est rempli, retenus par l'organisation. */
export function methodsOf(provider: Provider): string[] {
  const allowed = (Deno.env.get("PAYMENT_METHODS") ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  return Object.keys(provider.channels).filter((m) => !allowed.length || allowed.includes(m));
}

export function channelFor(provider: Provider, operator: string) {
  if (!methodsOf(provider).includes(operator)) throw new PublicError("METHODE_INDISPONIBLE");
  return provider.channels[operator];
}
