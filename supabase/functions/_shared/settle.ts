import { rpc } from "./http.ts";
import { providerByName } from "./provider.ts";

/** Relit l'état chez le prestataire du paiement, puis règle la commande. Rejouable sans risque. */
export async function checkAndSettle(providerName: string, token: string): Promise<{ status: string; changed: boolean }> {
  const provider = providerByName(providerName);
  if (!provider) throw new Error(`Prestataire inconnu : ${providerName}`);
  const v = await provider.verifyInvoice(token);
  return await rpc("settle_payment", {
    p_provider: provider.name,
    p_provider_ref: token,
    p_status: v.status,
    p_amount: v.amount,
    p_order_id: v.orderId,
    p_raw: v.raw,
  });
}
