// État d'une commande, pour l'acheteur qui revient du paiement.
// Relit le prestataire si la notification n'est pas encore arrivée.
import { db, PublicError, publicHandler, rpc, uuid } from "../_shared/http.ts";
import { checkAndSettle } from "../_shared/settle.ts";

async function read(orderId: string, deviceId: string) {
  const { data, error } = await db.from("orders")
    .select("id, reference, status, total_amount, paid_at, review_reason, reviewed_at, payments(id, status, provider, provider_ref), order_vote_items(votes, nomination_id)")
    .eq("id", orderId).eq("device_id", deviceId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new PublicError("COMMANDE_INTROUVABLE");
  return data;
}

Deno.serve(publicHandler(async (_req, body) => {
  const orderId = uuid(body.order_id);
  const deviceId = uuid(body.device_id);
  let order = await read(orderId, deviceId);

  const open = order.payments.find((p) => p.status === "pending" && p.provider_ref);
  if (open && await rpc<boolean>("claim_payment_check", { p_payment_id: open.id })) {
    try {
      await checkAndSettle(open.provider, open.provider_ref!);
      order = await read(orderId, deviceId);
    } catch (e) {
      console.error("order-status", order.reference, e instanceof Error ? e.message : e);
    }
  }
  return {
    order_id: order.id, reference: order.reference, status: order.status, amount: order.total_amount,
    paid_at: order.paid_at, a_verifier: order.review_reason !== null && order.reviewed_at === null,
    votes: order.order_vote_items[0]?.votes, nomination_id: order.order_vote_items[0]?.nomination_id,
  };
}));
