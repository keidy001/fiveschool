// Boutons « Payer » et « Refuser » de la page de paiement de démonstration (local seulement).
import { db, PublicError, publicHandler } from "../_shared/http.ts";
import { demoAllowed } from "../_shared/demo.ts";
import { checkAndSettle } from "../_shared/settle.ts";

Deno.serve(publicHandler(async (_req, body) => {
  if (!demoAllowed()) throw new PublicError("PAIEMENT_FERME");
  const token = String(body.token ?? "");
  const { data: payment } = await db.from("payments").select("id")
    .eq("provider", "demo-local").eq("provider_ref", token).maybeSingle();
  if (!payment) throw new PublicError("COMMANDE_INTROUVABLE");
  const status = body.accept === true ? "completed" : "cancelled";
  const { error } = await db.from("payment_events").upsert({
    provider: "demo-local", event_id: token, payment_id: payment.id, event_type: status,
    payload: { demo: true }, processed_at: new Date().toISOString(),
  }, { onConflict: "provider,event_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return await checkAndSettle("demo-local", token);
}));
