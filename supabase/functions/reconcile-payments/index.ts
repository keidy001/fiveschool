// Appelée toutes les 2 minutes par la base : relit les paiements en attente
// dont la notification s'est perdue.
import { db, env, rpc, sameSecret } from "../_shared/http.ts";
import { checkAndSettle } from "../_shared/settle.ts";

Deno.serve(async (req) => {
  try {
    const secret = req.headers.get("x-reconcile-secret") ?? "";
    if (!(await sameSecret(secret, env("RECONCILE_SECRET")))) return new Response("Refusé", { status: 401 });

    const { data, error } = await db.from("payments").select("id, provider, provider_ref")
      .eq("status", "pending").not("provider_ref", "is", null)
      .order("last_checked_at", { ascending: true, nullsFirst: true }).limit(50);
    if (error) throw new Error(error.message);

    let settled = 0, failed = 0;
    for (let i = 0; i < data.length; i += 5) {
      await Promise.all(data.slice(i, i + 5).map(async (p) => {
        try {
          if (!(await rpc<boolean>("claim_payment_check", { p_payment_id: p.id }))) return;
          if ((await checkAndSettle(p.provider, p.provider_ref)).changed) settled++;
        } catch (e) {
          failed++;
          console.error("reconcile", p.id, e instanceof Error ? e.message : e);
        }
      }));
    }
    return Response.json({ checked: data.length, settled, failed });
  } catch (e) {
    console.error("reconcile", e instanceof Error ? e.message : e);
    return new Response("Erreur", { status: 500 });
  }
});
