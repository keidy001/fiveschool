-- Orange Money : relire un paiement demande le numéro de commande envoyé à Orange,
-- et ses notifications ne portent qu'un jeton secret, dont on garde l'empreinte.
alter table public.payments
  add column provider_order_id text,
  add column notif_hash text;
create unique index payments_notif_hash on public.payments (provider, notif_hash);

drop function public.attach_checkout(uuid, text, text);
create function public.attach_checkout(p_payment_id uuid, p_provider_ref text, p_checkout_url text,
                                       p_provider_order_id text default null, p_notif_hash text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.payments
     set provider_ref = p_provider_ref, checkout_url = p_checkout_url, provider_order_id = p_provider_order_id,
         notif_hash = p_notif_hash, status = 'pending', updated_at = now()
   where id = p_payment_id and status = 'initiated' and provider_ref is null;
  if not found then raise exception 'PAIEMENT_DEJA_OUVERT'; end if;
end $$;
revoke execute on function public.attach_checkout from public, anon, authenticated;
grant execute on function public.attach_checkout to service_role;
