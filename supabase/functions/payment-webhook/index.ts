// Notification du prestataire, reçue sur /payment-webhook/<prestataire>. Elle ne fait que nous réveiller : le statut, le montant
// et la commande sont toujours relus chez lui avant de créditer.
import { db } from "../_shared/http.ts";
import { providerByName } from "../_shared/provider.ts";
import { checkAndSettle } from "../_shared/settle.ts";

const reply = (status: number, text: string) => new Response(text, { status });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "POST attendu");
  const text = await req.text();
  if (text.length > 50_000) return reply(413, "Trop long");

  const provider = providerByName(new URL(req.url).pathname.split("/").pop() ?? "");
  if (!provider) return reply(404, "Prestataire inconnu");

  try {
    const notification = await provider.readNotification(text, req.headers);
    if (!notification) return reply(401, "Signature refusée");
    const { token, status } = notification;
    if (!/^[\w-]{4,100}$/.test(token)) return reply(400, "Facture absente");

    const { data: payment, error } = await db.from("payments").select("id")
      .eq("provider", provider.name).eq("provider_ref", token).maybeSingle();
    if (error) throw new Error(error.message);
    if (!payment) return reply(404, "Facture inconnue");

    const eventId = `${token}:${status}`;
    const log = await db.from("payment_events").upsert({
      provider: provider.name, event_id: eventId, payment_id: payment.id,
      event_type: status, payload: { token, status }, signature_ok: true,
    }, { onConflict: "provider,event_id", ignoreDuplicates: true });
    if (log.error) throw new Error(log.error.message);

    // Une notification répétée est retraitée : le règlement ne crédite qu'une fois.
    await checkAndSettle(provider.name, token);
    await db.from("payment_events").update({ processed_at: new Date().toISOString() })
      .eq("provider", provider.name).eq("event_id", eventId);
    return reply(200, "OK");
  } catch (e) {
    console.error("webhook", e instanceof Error ? e.message : e);
    return reply(500, "Non traité"); // la tâche planifiée relira ce paiement
  }
});
