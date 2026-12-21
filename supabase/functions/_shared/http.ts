import { createClient } from "npm:@supabase/supabase-js@2.120.1";

export const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** Variable obligatoire : mieux vaut refuser de fonctionner que tourner mal configuré. */
export function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variable ${name} manquante`);
  return value;
}

const origins = () => (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((o) => o.trim()).filter(Boolean);

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  return origin && origins().includes(origin)
    ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    }
    : { "Vary": "Origin" };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/** Erreur dont le code peut être montré au visiteur. */
export class PublicError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

const MESSAGES: Record<string, [number, string]> = {
  REQUETE_INVALIDE: [400, "La demande est incomplète."],
  CGV_NON_ACCEPTEES: [400, "Acceptez les conditions pour continuer."],
  TELEPHONE_INVALIDE: [400, "Entrez un numéro malien à 8 chiffres."],
  METHODE_INDISPONIBLE: [400, "Ce moyen de paiement n'est pas encore disponible."],
  CANDIDAT_INTROUVABLE: [404, "Ce candidat n'existe pas."],
  COMMANDE_INTROUVABLE: [404, "Cette commande n'existe pas."],
  VOTE_FERME: [409, "Les votes sont fermés pour cette catégorie."],
  NOMBRE_DE_VOIX_INVALIDE: [400, "Choisissez entre 1 et 5 000 voix."],
  CLE_DEJA_UTILISEE: [409, "Recommencez votre vote depuis le début."],
  NUMERO_BLOQUE: [403, "Ce numéro ne peut pas voter. Contactez l'organisation."],
  TROP_DE_DEMANDES: [429, "Trop de demandes. Réessayez dans 10 minutes."],
  ACCES_REFUSE: [403, "Cette action est réservée aux super administrateurs."],
  MEMBRE_EXISTANT: [409, "Cette personne fait déjà partie de l'équipe."],
  INVITATION_IMPOSSIBLE: [502, "L'invitation n'est pas partie. Vérifiez l'adresse et réessayez."],
  PAIEMENT_FERME: [503, "Le paiement n'est pas encore ouvert."],
  PAIEMENT_INDISPONIBLE: [502, "Le service de paiement ne répond pas. Réessayez, rien n'a été débité."],
};

/** Enveloppe commune des fonctions appelées par le site. */
export function publicHandler(run: (req: Request, body: Record<string, unknown>) => Promise<unknown>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (req.method !== "POST") return json(req, { error: "METHODE_HTTP" }, 405);
    try {
      const text = await req.text();
      if (text.length > 4000) throw new PublicError("REQUETE_INVALIDE");
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new PublicError("REQUETE_INVALIDE");
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new PublicError("REQUETE_INVALIDE");
      return json(req, await run(req, body as Record<string, unknown>));
    } catch (e) {
      const code = e instanceof PublicError ? e.code : "";
      const known = MESSAGES[code];
      if (known) return json(req, { error: code, message: known[1] }, known[0]);
      console.error("erreur interne", e instanceof Error ? e.message : e);
      return json(req, { error: "ERREUR_INTERNE", message: "Une erreur est survenue. Réessayez." }, 500);
    }
  };
}

/** Appelle une fonction SQL ; ses codes d'erreur connus remontent au visiteur. */
export async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) {
    if (MESSAGES[error.message]) throw new PublicError(error.message);
    throw new Error(`${name}: ${error.message}`);
  }
  return data as T;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new PublicError("REQUETE_INVALIDE");
  return value.toLowerCase();
}

export async function sha512(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-512", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comparaison à durée constante : les deux valeurs sont d'abord hachées. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha512(a), sha512(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
