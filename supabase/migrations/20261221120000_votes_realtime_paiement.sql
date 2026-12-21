-- =====================================================================
-- Votes en temps réel et paiement sécurisé
--
-- Règles tenues par la base elle-même, même si une fonction serveur se trompe :
--   * le prix vient de vote_packs, jamais du navigateur ;
--   * une voix n'existe que pour une commande payée, une seule fois ;
--   * une voix ne se modifie pas et ne se supprime pas : elle se révoque ;
--   * le public lit le catalogue et les totaux, et n'écrit nulle part.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------
-- 1. Colonnes ajoutées
-- ---------------------------------------------------------------------
alter table artists
  add column school     text,
  add column grade      text,
  add column specialty  text;

alter table nominations add column code text unique;          -- code de vote affiché ('101')

alter table orders
  add column idempotency_key uuid unique,                     -- un double clic ne crée qu'une commande
  add column review_reason   text,                            -- argent reçu mais voix non créditées
  add column reviewed_at     timestamptz;
create index orders_a_verifier on orders (created_at) where review_reason is not null and reviewed_at is null;
create index on orders (ip_address, created_at);
create index on payments (order_id);

alter table payments add column last_checked_at timestamptz;
create index payments_en_attente on payments (created_at) where status in ('initiated', 'pending');

-- Un candidat n'apparaît qu'une fois par commande.
create unique index on order_vote_items (order_id, nomination_id);

-- ---------------------------------------------------------------------
-- 2. Droits : on retire tout, puis on rouvre la lecture utile
--    (la RLS ne couvre pas TRUNCATE, et une seule barrière ne suffit pas)
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

grant select on editions, categories, artists, nominations, nomination_assets, vote_packs,
  ticket_types, ticket_offers, grades, sponsors, legal_documents, nomination_totals, category_results
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Registre des voix : garde-fous
-- ---------------------------------------------------------------------
create or replace function private.guard_votes() returns trigger language plpgsql
set search_path = '' as $$
declare
  v_item   public.order_vote_items;
  v_status public.order_status;
begin
  if tg_op = 'DELETE' then
    raise exception 'Une voix ne se supprime pas : utiliser revoke_order()';
  end if;

  if tg_op = 'INSERT' then
    select * into v_item from public.order_vote_items where id = new.order_item_id;
    select status into v_status from public.orders where id = v_item.order_id;
    if v_status is distinct from 'paid' then
      raise exception 'Commande non payée : aucune voix ne peut être créditée';
    end if;
    if new.nomination_id <> v_item.nomination_id or new.votes <> v_item.votes then
      raise exception 'Les voix ne correspondent pas à la commande';
    end if;
    if not exists (select 1 from public.payments p
                    where p.order_id = v_item.order_id and p.status = 'succeeded') then
      raise exception 'Aucun paiement confirmé pour cette commande';
    end if;
    return new;
  end if;

  -- UPDATE : seule la révocation est permise
  if old.status <> 'valid' or new.status <> 'revoked'
     or (new.id, new.order_item_id, new.nomination_id, new.category_id, new.votes, new.credited_at)
        is distinct from
        (old.id, old.order_item_id, old.nomination_id, old.category_id, old.votes, old.credited_at) then
    raise exception 'Une voix créditée ne peut être que révoquée';
  end if;
  return new;
end $$;

create trigger votes_guard before insert or update or delete on votes
for each row execute function private.guard_votes();

-- ---------------------------------------------------------------------
-- 4. Temps réel
--    Canaux privés : le public écoute, seule la base émet. Sur un canal
--    public, n'importe quel visiteur pourrait diffuser de faux scores.
-- ---------------------------------------------------------------------
create policy "ecoute resultats et commandes" on realtime.messages
for select to anon, authenticated
using (
  extension = 'broadcast'
  and ((select realtime.topic()) like 'resultats:%' or (select realtime.topic()) like 'commande:%')
);
-- Aucune politique INSERT : un visiteur ne peut rien envoyer.

-- Le total complet est envoyé (pas seulement l'écart) : un message perdu se
-- rattrape tout seul au message suivant.
create or replace function private.broadcast_total() returns trigger language plpgsql
security definer set search_path = '' as $$
declare
  v_slug text;
begin
  select e.slug into v_slug
    from public.categories c join public.editions e on e.id = c.edition_id
   where c.id = new.category_id and e.show_results and e.results_mode <> 'hidden';
  if v_slug is null then return null; end if;

  perform realtime.send(
    jsonb_build_object(
      'nomination_id', new.nomination_id,
      'category_id',   new.category_id,
      'total_votes',   new.total_votes,
      'delta',         new.total_votes - case when tg_op = 'UPDATE' then old.total_votes else 0 end,
      'updated_at',    new.updated_at),
    'total', 'resultats:' || v_slug, true);
  return null;
end $$;

create trigger totals_broadcast after insert or update of total_votes on nomination_totals
for each row execute function private.broadcast_total();

-- L'acheteur voit sa commande basculer sans recharger. Le canal porte l'identifiant
-- aléatoire de la commande, et le message ne contient ni téléphone ni montant.
create or replace function private.broadcast_order() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('order_id', new.id, 'status', new.status, 'a_verifier', new.review_reason is not null),
    'statut', 'commande:' || new.id, true);
  return null;
end $$;

create trigger orders_broadcast after update of status, review_reason on orders
for each row when (old.status is distinct from new.status or old.review_reason is distinct from new.review_reason)
execute function private.broadcast_order();

-- ---------------------------------------------------------------------
-- 5. Vue publique : tout ce qu'affiche le site en une requête
-- ---------------------------------------------------------------------
create view nominee_cards with (security_invoker = true) as
select n.id, n.code, n.share_slug, e.slug as edition_slug,
       c.id as category_id, c.slug as category_slug, c.name as category_name,
       a.stage_name as name, a.school, a.grade, a.specialty, a.bio,
       coalesce(n.card_image_url, a.photo_url) as image_url,
       case when e.show_results and e.results_mode <> 'hidden' then coalesce(t.total_votes, 0) end as total_votes
  from nominations n
  join categories c on c.id = n.category_id
  join editions   e on e.id = c.edition_id
  join artists    a on a.id = n.artist_id
  left join nomination_totals t on t.nomination_id = n.id
 where n.is_active;
grant select on nominee_cards to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Créer une commande (appelée par la fonction serveur uniquement)
-- ---------------------------------------------------------------------
create or replace function create_vote_order(
  p_device_id uuid, p_idempotency_key uuid, p_nomination_id uuid, p_votes int,
  p_method payment_method, p_operator text, p_phone text, p_email text,
  p_terms_accepted boolean, p_provider text, p_ip inet default null, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nom      record;
  v_pack     public.vote_packs;
  v_amount   int;
  v_order    public.orders;
  v_payment  public.payments;
  v_item     public.order_vote_items;
begin
  if p_device_id is null or p_idempotency_key is null then raise exception 'REQUETE_INVALIDE'; end if;
  if p_terms_accepted is not true then raise exception 'CGV_NON_ACCEPTEES'; end if;

  -- Les demandes d'un même appareil passent une par une.
  perform pg_advisory_xact_lock(hashtextextended(p_device_id::text, 0));

  -- Même clé : on rend la commande déjà créée, sans en ouvrir une autre.
  select * into v_order from public.orders where idempotency_key = p_idempotency_key;
  if found then
    select * into v_item from public.order_vote_items where order_id = v_order.id;
    if v_order.device_id is distinct from p_device_id
       or v_item.nomination_id is distinct from p_nomination_id or v_item.votes is distinct from p_votes then
      raise exception 'CLE_DEJA_UTILISEE';
    end if;
    select * into v_payment from public.payments where order_id = v_order.id order by created_at desc limit 1;
    return jsonb_build_object('order_id', v_order.id, 'reference', v_order.reference, 'amount', v_order.total_amount,
      'status', v_order.status, 'payment_id', v_payment.id, 'checkout_url', v_payment.checkout_url, 'existing', true);
  end if;

  select e.id as edition_id, e.status,
         coalesce(c.voting_opens_at,  e.voting_opens_at)  as opens_at,
         coalesce(c.voting_closes_at, e.voting_closes_at) as closes_at
    into v_nom
    from public.nominations n
    join public.categories c on c.id = n.category_id and c.is_active
    join public.editions   e on e.id = c.edition_id
   where n.id = p_nomination_id and n.is_active;
  if not found then raise exception 'CANDIDAT_INTROUVABLE'; end if;
  if v_nom.status <> 'voting_open' or now() < coalesce(v_nom.opens_at, '-infinity')
     or now() >= coalesce(v_nom.closes_at, 'infinity') then
    raise exception 'VOTE_FERME';
  end if;

  -- Prix : pack exact, sinon tarif unitaire dans ses bornes.
  select * into v_pack from public.vote_packs
   where edition_id = v_nom.edition_id and is_active and not is_custom and votes = p_votes
   order by price limit 1;
  if found then
    v_amount := v_pack.price;
  else
    select * into v_pack from public.vote_packs
     where edition_id = v_nom.edition_id and is_active and is_custom
       and p_votes between coalesce(min_votes, 1) and coalesce(max_votes, 5000)
     order by unit_price limit 1;
    if not found then raise exception 'NOMBRE_DE_VOIX_INVALIDE'; end if;
    v_amount := p_votes * v_pack.unit_price;
  end if;
  if v_amount <= 0 then raise exception 'MONTANT_INVALIDE'; end if;

  if exists (select 1 from public.blocked_phones where phone = p_phone) then raise exception 'NUMERO_BLOQUE'; end if;

  -- Freins anti-abus. Le seuil par adresse IP est large : les opérateurs mobiles
  -- font sortir beaucoup d'abonnés par la même adresse.
  if (select count(*) from public.orders where device_id = p_device_id and created_at > now() - interval '10 minutes') >= 8
     or (select count(*) from public.orders where phone = p_phone and created_at > now() - interval '10 minutes') >= 8
     or (p_ip is not null and
         (select count(*) from public.orders where ip_address = p_ip and created_at > now() - interval '10 minutes') >= 200) then
    raise exception 'TROP_DE_DEMANDES';
  end if;

  insert into public.devices (id, user_agent) values (p_device_id, left(p_user_agent, 300))
  on conflict (id) do update set last_seen_at = now();

  insert into public.orders (reference, edition_id, kind, device_id, email, phone, total_amount, payment_method,
                             terms_accepted_at, ip_address, user_agent, expires_at, idempotency_key)
  values ('FS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
          v_nom.edition_id, 'vote', p_device_id, nullif(p_email, '')::public.citext, p_phone, v_amount, p_method,
          now(), p_ip, left(p_user_agent, 300), now() + interval '25 hours', p_idempotency_key)
  returning * into v_order;

  insert into public.order_vote_items (order_id, nomination_id, vote_pack_id, votes, amount)
  values (v_order.id, p_nomination_id, v_pack.id, p_votes, v_amount);

  insert into public.payments (order_id, provider, method, operator, payer_phone, amount)
  values (v_order.id, p_provider, p_method, p_operator, p_phone, v_amount)
  returning * into v_payment;

  return jsonb_build_object('order_id', v_order.id, 'reference', v_order.reference, 'amount', v_amount,
    'status', v_order.status, 'payment_id', v_payment.id, 'checkout_url', null, 'existing', false);
end $$;

-- Enregistre la facture ouverte chez le prestataire.
create or replace function attach_checkout(p_payment_id uuid, p_provider_ref text, p_checkout_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.payments
     set provider_ref = p_provider_ref, checkout_url = p_checkout_url, status = 'pending', updated_at = now()
   where id = p_payment_id and status = 'initiated' and provider_ref is null;
  if not found then raise exception 'PAIEMENT_DEJA_OUVERT'; end if;
end $$;

-- Un seul appel à la fois au prestataire pour un même paiement.
create or replace function claim_payment_check(p_payment_id uuid, p_min_interval interval default '4 seconds')
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.payments set last_checked_at = now()
   where id = p_payment_id and (last_checked_at is null or last_checked_at < now() - p_min_interval);
  return found;
end $$;

-- ---------------------------------------------------------------------
-- 7. Régler un paiement
--    N'est appelée qu'avec un statut relu chez le prestataire, jamais avec
--    le contenu d'une notification. Rejouable sans effet supplémentaire.
-- ---------------------------------------------------------------------
create or replace function private.credit_order(p_order_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.votes (order_item_id, nomination_id, category_id, customer_id, votes)
  select i.id, i.nomination_id, n.category_id, o.customer_id, i.votes
    from public.order_vote_items i
    join public.nominations n on n.id = i.nomination_id
    join public.orders o on o.id = i.order_id
   where i.order_id = p_order_id
   order by i.nomination_id
  on conflict (order_item_id) do nothing;
$$;

create or replace function settle_payment(
  p_provider text, p_provider_ref text, p_status text, p_amount int, p_order_id uuid, p_raw jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_payment public.payments;
  v_order   public.orders;
  v_closes  timestamptz;
  v_reason  text;
begin
  select * into v_payment from public.payments where provider = p_provider and provider_ref = p_provider_ref;
  if not found then raise exception 'PAIEMENT_INCONNU'; end if;
  -- Toujours verrouiller la commande avant le paiement.
  select * into v_order   from public.orders   where id = v_payment.order_id for update;
  select * into v_payment from public.payments where id = v_payment.id for update;
  if p_order_id is distinct from v_order.id then raise exception 'COMMANDE_INCOHERENTE'; end if;

  if v_payment.status in ('succeeded', 'refunded', 'charged_back') then
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', false);
  end if;

  if p_status in ('failed', 'cancelled') then
    update public.payments set status = p_status::public.payment_status, raw_response = p_raw, updated_at = now()
     where id = v_payment.id;
    update public.orders set status = p_status::public.order_status, updated_at = now()
     where id = v_order.id and status = 'pending';
    select * into v_order from public.orders where id = v_payment.order_id;
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', true);
  elsif p_status is distinct from 'completed' then
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', false);
  end if;

  -- Montant différent : on ne crédite rien et on signale.
  if p_amount is distinct from v_payment.amount or v_payment.amount <> v_order.total_amount then
    update public.payments set status = 'failed', failure_reason = 'montant_incoherent', raw_response = p_raw, updated_at = now()
     where id = v_payment.id;
    update public.orders set review_reason = 'montant_incoherent', updated_at = now() where id = v_order.id;
    insert into public.audit_logs (actor_type, action, entity_type, entity_id, data)
    values ('webhook', 'payment.amount_mismatch', 'payment', v_payment.id,
            jsonb_build_object('attendu', v_payment.amount, 'recu', p_amount));
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', true, 'review', 'montant_incoherent');
  end if;

  update public.payments set status = 'succeeded', raw_response = p_raw, failure_reason = null, updated_at = now()
   where id = v_payment.id;

  -- L'argent est encaissé. Reste à savoir si les voix peuvent être créditées.
  select min(coalesce(c.voting_closes_at, e.voting_closes_at)) into v_closes
    from public.order_vote_items i
    join public.nominations n on n.id = i.nomination_id
    join public.categories  c on c.id = n.category_id
    join public.editions    e on e.id = c.edition_id
   where i.order_id = v_order.id;
  v_reason := case
    when v_order.status in ('paid', 'refunded', 'disputed') then 'double_paiement'
    when exists (select 1 from public.blocked_phones b where b.phone = v_order.phone) then 'numero_bloque'
    when now() > v_closes + interval '30 minutes' then 'paiement_tardif'
  end;

  update public.orders
     set status = case when status in ('refunded', 'disputed') then status else 'paid' end,
         paid_at = coalesce(paid_at, now()), review_reason = coalesce(v_reason, review_reason),
         reviewed_at = case when v_reason is null then reviewed_at end, updated_at = now()
   where id = v_order.id
  returning * into v_order;

  if v_reason is null then perform private.credit_order(v_order.id); end if;

  insert into public.audit_logs (actor_type, action, entity_type, entity_id, data)
  values ('webhook', case when v_reason is null then 'order.paid' else 'order.review' end, 'order', v_order.id,
          jsonb_build_object('payment_id', v_payment.id, 'raison', v_reason));
  return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', true, 'review', v_reason);
end $$;

-- ---------------------------------------------------------------------
-- 8. Décisions humaines : contestation, remboursement, dossier à vérifier
-- ---------------------------------------------------------------------
create or replace function revoke_order(p_order_id uuid, p_outcome text, p_reason text,
                                        p_block_phone boolean default false, p_admin_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if p_outcome is null or p_outcome not in ('refunded', 'disputed') then raise exception 'ISSUE_INVALIDE'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'paid' then raise exception 'COMMANDE_NON_PAYEE'; end if;

  update public.votes v set status = 'revoked', revoked_at = now(), revoke_reason = p_reason
    from public.order_vote_items i
   where i.order_id = p_order_id and v.order_item_id = i.id and v.status = 'valid';
  update public.payments
     set status = (case p_outcome when 'refunded' then 'refunded' else 'charged_back' end)::public.payment_status, updated_at = now()
   where order_id = p_order_id and status = 'succeeded';
  update public.orders
     set status = p_outcome::public.order_status, reviewed_at = now(), updated_at = now() where id = p_order_id;
  if p_block_phone and v_order.phone is not null then
    insert into public.blocked_phones (phone, reason, order_id, blocked_by)
    values (v_order.phone, p_reason, p_order_id, p_admin_id) on conflict (phone) do nothing;
  end if;
  insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id, data)
  values (case when p_admin_id is null then 'system' else 'admin' end, p_admin_id, 'order.' || p_outcome, 'order', p_order_id,
          jsonb_build_object('raison', p_reason, 'numero_bloque', p_block_phone));
end $$;

-- Crédite après examen une commande payée mais retenue (paiement confirmé trop tard).
create or replace function credit_reviewed_order(p_order_id uuid, p_admin_id uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'paid' or v_order.reviewed_at is not null
     or v_order.review_reason is distinct from 'paiement_tardif' then
    raise exception 'DOSSIER_NON_CREDITABLE';
  end if;
  perform private.credit_order(p_order_id);
  update public.orders set reviewed_at = now(), updated_at = now() where id = p_order_id;
  insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id)
  values (case when p_admin_id is null then 'system' else 'admin' end, p_admin_id, 'order.credited_after_review', 'order', p_order_id);
end $$;

-- ---------------------------------------------------------------------
-- 9. « Mes votes » : l'identifiant d'appareil, aléatoire et connu du seul
--    navigateur, sert de clé. Le téléphone n'est jamais renvoyé.
-- ---------------------------------------------------------------------
create or replace function my_vote_orders(p_device_id uuid)
returns table (order_id uuid, reference text, status order_status, a_verifier boolean, amount int, votes int,
               voix_creditees boolean, nomination_id uuid, nominee_name text, operator text,
               created_at timestamptz, paid_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.reference, o.status, o.review_reason is not null and o.reviewed_at is null, o.total_amount, i.votes,
         exists (select 1 from public.votes v where v.order_item_id = i.id and v.status = 'valid'),
         i.nomination_id, a.stage_name,
         (select p.operator from public.payments p where p.order_id = o.id order by p.created_at desc limit 1),
         o.created_at, o.paid_at
    from public.orders o
    join public.order_vote_items i on i.order_id = o.id
    join public.nominations n on n.id = i.nomination_id
    join public.artists a on a.id = n.artist_id
   where o.device_id = p_device_id and o.kind = 'vote'
   order by o.created_at desc
   limit 100;
$$;

-- ---------------------------------------------------------------------
-- 10. Tâches planifiées
-- ---------------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Commandes jamais ouvertes chez le prestataire, ou dépassées depuis plus d'un jour.
create or replace function private.expire_orders() returns void language sql
security definer set search_path = '' as $$
  with vieux as (
    update public.orders o set status = 'expired', updated_at = now()
     where o.status = 'pending' and o.review_reason is null
       and (o.expires_at < now()
            or (o.created_at < now() - interval '30 minutes'
                and not exists (select 1 from public.payments p where p.order_id = o.id and p.provider_ref is not null)))
    returning o.id)
  update public.payments p set status = 'cancelled', failure_reason = 'expire', updated_at = now()
    from vieux where p.order_id = vieux.id and p.status in ('initiated', 'pending');
$$;

-- Relit les paiements en attente, au cas où une notification se serait perdue.
-- L'adresse et le secret sont dans Vault ; tant qu'ils manquent, rien ne part.
create or replace function private.call_reconcile() returns void language plpgsql
security definer set search_path = '' as $$
declare
  v_url    text := (select decrypted_secret from vault.decrypted_secrets where name = 'reconcile_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'reconcile_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  if not exists (select 1 from public.payments where status = 'pending') then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-reconcile-secret', v_secret));
end $$;

select cron.schedule('votes-expirer-commandes', '*/10 * * * *', 'select private.expire_orders()');
select cron.schedule('votes-relire-paiements', '*/2 * * * *', 'select private.call_reconcile()');

-- ---------------------------------------------------------------------
-- 11. Qui peut appeler quoi
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function create_vote_order, attach_checkout, claim_payment_check, settle_payment,
  revoke_order, credit_reviewed_order to service_role;
grant execute on function my_vote_orders to anon, authenticated, service_role;
