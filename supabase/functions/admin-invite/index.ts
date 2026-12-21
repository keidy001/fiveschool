// Invite un membre de l'équipe. Réservé aux super administrateurs.
// La personne choisit elle-même son mot de passe depuis le lien reçu par e-mail.
import { db, env, PublicError, publicHandler } from "../_shared/http.ts";

const ROLES = ["super_admin", "admin", "content", "finance"];

Deno.serve(publicHandler(async (req, body) => {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) throw new PublicError("ACCES_REFUSE");
  const { data: me } = await db.from("admin_users").select("id").eq("user_id", user.id)
    .eq("is_active", true).eq("role", "super_admin").maybeSingle();
  if (!me) throw new PublicError("ACCES_REFUSE");

  const email = String(body.email ?? "").trim().toLowerCase();
  const role = String(body.role ?? "");
  const name = String(body.name ?? "").trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ROLES.includes(role) || !name) throw new PublicError("REQUETE_INVALIDE");

  const { data: known } = await db.from("admin_users").select("user_id").eq("email", email).maybeSingle();
  if (known?.user_id) throw new PublicError("MEMBRE_EXISTANT");

  const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${env("SITE_URL").replace(/\/$/, "")}/admin/mot-de-passe`,
  });
  if (error) {
    console.error("invitation", error.message);
    throw new PublicError("INVITATION_IMPOSSIBLE");
  }
  const saved = await db.from("admin_users").upsert(
    { email, full_name: name, role, user_id: data.user.id, is_active: true }, { onConflict: "email" });
  if (saved.error) throw new Error(saved.error.message);
  await db.from("audit_logs").insert({
    actor_type: "admin", actor_id: me.id, action: "admin_users.invite", entity_type: "admin_users", data: { email, role },
  });
  return { ok: true };
}));
