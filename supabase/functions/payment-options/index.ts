// Dit au site si le paiement est ouvert et quels moyens proposer.
import { PublicError, publicHandler } from "../_shared/http.ts";
import { activeProvider, methodsOf } from "../_shared/provider.ts";

Deno.serve(publicHandler(() => {
  try {
    const provider = activeProvider();
    return Promise.resolve({ open: true, methods: methodsOf(provider), demo: provider.name === "demo-local" });
  } catch (e) {
    if (e instanceof PublicError) return Promise.resolve({ open: false, methods: [], demo: false });
    throw e;
  }
}));
