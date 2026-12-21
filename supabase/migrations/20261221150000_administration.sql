-- =====================================================================
-- Espace d'administration : comptes, droits par rôle, photos, journal
--   super_admin : tout, dont l'équipe      admin   : tout sauf l'équipe
--   content     : candidats, photos, textes finance : paiements et litiges
-- Le navigateur de l'administrateur parle directement à la base : ce sont
-- ces règles, et non l'interface, qui protègent les données.
-- =====================================================================

alter table admin_users add column user_id uuid unique references auth.users(id) on delete set null;

alter table editions
  add column contact_email   text,
  add column contact_phone   text,
  add column contact_address text;

-- ---------------------------------------------------------------------
-- 1. Qui est connecté ?
--    Lien par identifiant de compte, jamais par e-mail : un e-mail se choisit.
-- ---------------------------------------------------------------------
create or replace function private.has_role(variadic p_roles public.admin_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users
                  where user_id = (select auth.uid()) and is_active and role = any (p_roles));
$$;

create or replace function private.require_role(variadic p_roles public.admin_role[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.admin_users
   where user_id = (select auth.uid()) and is_active and role = any (p_roles);
  if v_id is null then raise exception 'ACCES_REFUSE' using errcode = '42501'; end if;
  return v_id;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.has_role to authenticated;

-- ---------------------------------------------------------------------
-- 2. Lecture et écriture par rôle
-- ---------------------------------------------------------------------
-- Catalogue : lecture complète pour l'équipe (le public ne voit que l'actif)
do $$
declare t text;
begin
  foreach t in array array['editions','categories','nominations','vote_packs','legal_documents'] loop
    execute format($p$create policy "equipe lit" on public.%I for select to authenticated
      using ((select private.has_role('super_admin','admin','content','finance')))$p$, t);
  end loop;
  -- Contenu : candidats, catégories, partenaires
  foreach t in array array['categories','artists','nominations','sponsors'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy "contenu ajoute" on public.%I for insert to authenticated
      with check ((select private.has_role('super_admin','admin','content')))$p$, t);
    execute format($p$create policy "contenu modifie" on public.%I for update to authenticated
      using ((select private.has_role('super_admin','admin','content')))
      with check ((select private.has_role('super_admin','admin','content')))$p$, t);
    execute format($p$create policy "contenu supprime" on public.%I for delete to authenticated
      using ((select private.has_role('super_admin','admin','content')))$p$, t);
  end loop;
  -- Argent et données personnelles
  foreach t in array array['orders','order_vote_items','payments','votes','blocked_phones'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format($p$create policy "finance lit" on public.%I for select to authenticated
      using ((select private.has_role('super_admin','admin','finance')))$p$, t);
  end loop;
end $$;

-- Prix et dates : administrateurs seulement
grant update on editions, vote_packs to authenticated;
create policy "admin modifie" on editions for update to authenticated
  using ((select private.has_role('super_admin','admin'))) with check ((select private.has_role('super_admin','admin')));
create policy "admin modifie" on vote_packs for update to authenticated
  using ((select private.has_role('super_admin','admin'))) with check ((select private.has_role('super_admin','admin')));

-- Textes légaux : une version publiée ne se modifie plus, on en publie une nouvelle
grant insert on legal_documents to authenticated;
create policy "admin publie" on legal_documents for insert to authenticated
  with check ((select private.has_role('super_admin','admin')));

-- Équipe et journal
grant select on admin_users, audit_logs to authenticated;
grant update (role, is_active, full_name) on admin_users to authenticated;
create policy "se lire soi-meme" on admin_users for select to authenticated using (user_id = (select auth.uid()));
create policy "admin lit equipe" on admin_users for select to authenticated using ((select private.has_role('super_admin','admin')));
-- Personne ne change son propre rôle : il reste donc toujours un super_admin.
create policy "super_admin modifie les autres" on admin_users for update to authenticated
  using ((select private.has_role('super_admin')) and user_id is distinct from (select auth.uid()))
  with check ((select private.has_role('super_admin')) and user_id is distinct from (select auth.uid()));
create policy "admin lit journal" on audit_logs for select to authenticated using ((select private.has_role('super_admin','admin')));

-- ---------------------------------------------------------------------
-- 3. Journal des modifications faites par l'équipe
-- ---------------------------------------------------------------------
create or replace function private.audit_change() returns trigger language plpgsql
security definer set search_path = '' as $$
declare
  v_admin uuid;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_diff jsonb;
begin
  select id into v_admin from public.admin_users where user_id = (select auth.uid());
  if v_admin is null then return null; end if;   -- migrations et serveur : déjà tracés ailleurs
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, jsonb_build_array(v_old -> n.key, n.value)) into v_diff
      from jsonb_each(v_new) n where n.value is distinct from v_old -> n.key and n.key <> 'updated_at';
    if v_diff is null then return null; end if;
  else
    v_diff := coalesce(v_new, v_old) - 'content_md';
  end if;
  insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id, data)
  values ('admin', v_admin, tg_table_name || '.' || lower(tg_op), tg_table_name, (coalesce(v_new, v_old) ->> 'id')::uuid, v_diff);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['editions','categories','artists','nominations','vote_packs','sponsors','legal_documents','admin_users'] loop
    execute format('create trigger audit_change after insert or update or delete on public.%I
      for each row execute function private.audit_change()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Actions sensibles : le rôle est vérifié, l'auteur est inscrit au journal
-- ---------------------------------------------------------------------
create or replace function admin_revoke_order(p_order_id uuid, p_outcome text, p_reason text, p_block_phone boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_role('super_admin', 'admin', 'finance');
begin
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'MOTIF_OBLIGATOIRE'; end if;
  perform public.revoke_order(p_order_id, p_outcome, trim(p_reason), p_block_phone, v_admin);
end $$;

create or replace function admin_credit_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.credit_reviewed_order(p_order_id, private.require_role('super_admin', 'admin', 'finance'));
end $$;

-- Classe un dossier sans créditer de voix (montant faux, double paiement, numéro bloqué…)
create or replace function admin_close_review(p_order_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_role('super_admin', 'admin', 'finance');
begin
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'MOTIF_OBLIGATOIRE'; end if;
  update public.orders set reviewed_at = now(), updated_at = now()
   where id = p_order_id and review_reason is not null and reviewed_at is null;
  if not found then raise exception 'DOSSIER_DEJA_CLASSE'; end if;
  insert into public.audit_logs (actor_type, actor_id, action, entity_type, entity_id, data)
  values ('admin', v_admin, 'order.review_closed', 'order', p_order_id, jsonb_build_object('note', trim(p_note)));
end $$;

create or replace function admin_unblock_phone(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_role('super_admin', 'admin', 'finance');
begin
  delete from public.blocked_phones where phone = p_phone;
  if not found then raise exception 'NUMERO_INTROUVABLE'; end if;
  insert into public.audit_logs (actor_type, actor_id, action, entity_type, data)
  values ('admin', v_admin, 'phone.unblocked', 'phone', jsonb_build_object('telephone', p_phone));
end $$;

create or replace function admin_stats(p_edition_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role('super_admin', 'admin', 'finance');
  return jsonb_build_object(
    'recette', (select coalesce(sum(total_amount), 0) from public.orders where edition_id = p_edition_id and kind = 'vote' and status = 'paid'),
    'recette_jour', (select coalesce(sum(total_amount), 0) from public.orders where edition_id = p_edition_id and kind = 'vote' and status = 'paid' and paid_at >= date_trunc('day', now())),
    'commandes_payees', (select count(*) from public.orders where edition_id = p_edition_id and kind = 'vote' and status = 'paid'),
    'en_attente', (select count(*) from public.orders where edition_id = p_edition_id and kind = 'vote' and status = 'pending' and review_reason is null),
    'a_verifier', (select count(*) from public.orders where edition_id = p_edition_id and review_reason is not null and reviewed_at is null),
    'voix', (select coalesce(sum(t.total_votes), 0) from public.nomination_totals t join public.categories c on c.id = t.category_id where c.edition_id = p_edition_id),
    -- Bamako est à l'heure UTC : les jours correspondent
    'par_jour', (select coalesce(jsonb_agg(jsonb_build_object('jour', d::date, 'montant', coalesce(s.montant, 0), 'voix', coalesce(s.voix, 0)) order by d), '[]')
                   from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d
                   left join (select date_trunc('day', o.paid_at) j, sum(i.amount) montant, sum(i.votes) voix
                                from public.orders o join public.order_vote_items i on i.order_id = o.id
                               where o.edition_id = p_edition_id and o.status = 'paid' and o.paid_at >= now() - interval '15 days'
                               group by 1) s on s.j = d),
    'par_moyen', (select coalesce(jsonb_agg(x order by x.montant desc), '[]') from (
                   select coalesce(p.operator, 'inconnu') as moyen, count(*) as nombre, sum(p.amount) as montant
                     from public.payments p join public.orders o on o.id = p.order_id
                    where o.edition_id = p_edition_id and o.kind = 'vote' and p.status = 'succeeded' group by 1) x));
end $$;

revoke execute on function admin_revoke_order, admin_credit_order, admin_close_review, admin_unblock_phone, admin_stats from public, anon;
grant execute on function admin_revoke_order, admin_credit_order, admin_close_review, admin_unblock_phone, admin_stats to authenticated;

-- ---------------------------------------------------------------------
-- 5. Photos des candidats
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "contenu lit les photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select private.has_role('super_admin','admin','content')));
create policy "contenu ajoute des photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select private.has_role('super_admin','admin','content')));
create policy "contenu retire des photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select private.has_role('super_admin','admin','content')));

-- ---------------------------------------------------------------------
-- 6. Vue publique : ordre d'affichage et lauréats (révélés après la clôture)
-- ---------------------------------------------------------------------
create or replace view nominee_cards with (security_invoker = true) as
select n.id, n.code, n.share_slug, e.slug as edition_slug,
       c.id as category_id, c.slug as category_slug, c.name as category_name,
       a.stage_name as name, a.school, a.grade, a.specialty, a.bio,
       coalesce(n.card_image_url, a.photo_url) as image_url,
       case when e.show_results and e.results_mode <> 'hidden' then coalesce(t.total_votes, 0) end as total_votes,
       c.sort_order as category_order,
       n.is_winner
  from nominations n
  join categories c on c.id = n.category_id and c.is_active
  join editions   e on e.id = c.edition_id
  join artists    a on a.id = n.artist_id
  left join nomination_totals t on t.nomination_id = n.id
 where n.is_active;
revoke all on nominee_cards from anon, authenticated;
grant select on nominee_cards to anon, authenticated;

-- Désigner un lauréat, c'est l'annoncer : impossible tant que le vote n'est pas clos.
create or replace function private.guard_winner() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  if new.is_winner and not exists (
    select 1 from public.categories c join public.editions e on e.id = c.edition_id
     where c.id = new.category_id and e.status in ('voting_closed', 'archived')) then
    raise exception 'VOTE_NON_CLOS';
  end if;
  return new;
end $$;
revoke execute on function private.guard_winner from public, anon, authenticated;
create trigger winner_guard before insert or update of is_winner on nominations
for each row execute function private.guard_winner();
