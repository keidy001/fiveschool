// Ouvre une commande de voix et renvoie l'adresse de paiement.
// Le prix est calculé par la base : tout montant envoyé par le navigateur est ignoré.
import { db, PublicError, publicHandler, rpc, uuid } from "../_shared/http.ts";
import { activeProvider, channelFor } from "../_shared/provider.ts";

type Order = {
  order_id: string; reference: string; amount: number; status: string;
  payment_id: string; checkout_url: string | null; existing: boolean;
};

function phoneMali(value: unknown): string {
  const digits = String(value ?? "").replace(/[\s.\-()]/g, "").replace(/^(\+|00)?223(?=\d{8}$)/, "");
  if (!/^[5-9]\d{7}$/.test(digits)) throw new PublicError("TELEPHONE_INVALIDE");
  return "+223" + digits;
}

Deno.serve(publicHandler(async (req, body) => {
  const provider = activeProvider();
  const operator = String(body.operator ?? "");
  const { channel, method } = channelFor(provider, operator);
  const votes = body.votes;
  if (!Number.isInteger(votes) || (votes as number) < 1 || (votes as number) > 5000) {
    throw new PublicError("NOMBRE_DE_VOIX_INVALIDE");
  }
  // Par carte, on peut voter de l'étranger : aucun numéro malien n'est exigé.
  const phone = method === "card" && !body.phone ? null : phoneMali(body.phone);
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();

  const order = await rpc<Order>("create_vote_order", {
    p_device_id: uuid(body.device_id),
    p_idempotency_key: uuid(body.idempotency_key),
    p_nomination_id: uuid(body.nomination_id),
    p_votes: votes,
    p_method: method,
    p_operator: operator,
    p_phone: phone,
    p_email: null,
    p_terms_accepted: body.terms_accepted === true,
    p_provider: provider.name,
    p_ip: /^[0-9a-f.:]+$/i.test(ip) ? ip : null,
    p_user_agent: req.headers.get("user-agent"),
  });

  let url = order.checkout_url;
  if (!url && order.status === "pending") {
    let invoice;
    try {
      invoice = await provider.createInvoice({
        orderId: order.order_id, reference: order.reference, amount: order.amount, channel, phone,
        description: `${votes} voix FIVE SCHOOL (${order.reference})`,
      });
    } catch (e) {
      console.error("création facture", provider.name, order.reference, e instanceof Error ? e.message : e);
      throw new PublicError("PAIEMENT_INDISPONIBLE");
    }
    const { error } = await db.rpc("attach_checkout", {
      p_payment_id: order.payment_id, p_provider_ref: invoice.token, p_checkout_url: invoice.url,
      p_provider_order_id: invoice.providerOrderId ?? null, p_notif_hash: invoice.notifHash ?? null,
    });
    if (!error) {
      url = invoice.url;
    } else if (error.message === "PAIEMENT_DEJA_OUVERT") {
      // Double clic simultané : on rend la première facture, celle-ci est abandonnée.
      const { data } = await db.from("payments").select("checkout_url").eq("id", order.payment_id).single();
      url = data?.checkout_url ?? null;
    } else {
      throw new Error(error.message);
    }
  }
  return {
    order_id: order.order_id, reference: order.reference, amount: order.amount,
    status: order.status, checkout_url: url,
  };
}));
