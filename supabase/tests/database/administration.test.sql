-- npx supabase test db   (tout est annulé à la fin)
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) select ('90000000-0000-4000-8000-00000000000' || i)::uuid, 'role' || i || '@test.invalid' from generate_series(1, 6) i;
insert into admin_users (email, role, user_id, is_active) values
  ('role1@test.invalid', 'super_admin', '90000000-0000-4000-8000-000000000001', true),
  ('role2@test.invalid', 'admin',       '90000000-0000-4000-8000-000000000002', true),
  ('role3@test.invalid', 'content',     '90000000-0000-4000-8000-000000000003', true),
  ('role4@test.invalid', 'finance',     '90000000-0000-4000-8000-000000000004', true),
  ('role5@test.invalid', 'admin',       '90000000-0000-4000-8000-000000000005', false);
-- role6 : compte connecté, mais hors de l'équipe
insert into editions (id, slug, name, number, ceremony_at, voting_opens_at, voting_closes_at, status)
values ('e0000000-0000-4000-8000-000000000001', 't-ed', 'Test', 9999, now(), now() - interval '1 day', now() + interval '1 day', 'voting_open');
insert into categories (id, edition_id, slug, name) values ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 't-cat', 'Cat');
insert into artists (id, slug, stage_name) values ('a0000000-0000-4000-8000-000000000001', 't-art', 'Élève');
insert into nominations (id, category_id, artist_id, share_slug) values ('b0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 't-nom');
insert into vote_packs (edition_id, name, votes, price) values ('e0000000-0000-4000-8000-000000000001', '25', 25, 5000);
create temp table o as select public.create_vote_order(gen_random_uuid(), gen_random_uuid(), 'b0000000-0000-4000-8000-000000000001', 25, 'mobile_money', 'wave', '+22370000009', null, true, 'essai') as v;
grant select on o to authenticated, anon;
do $$ declare c jsonb := (select v from o); begin
  perform public.attach_checkout((c->>'payment_id')::uuid, 'tok_adm', 'https://exemple.test/x');
  perform public.settle_payment('essai', 'tok_adm', 'completed', 5000, (c->>'order_id')::uuid);
end $$;

create function pg_temp.je_suis(i int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '90000000-0000-4000-8000-00000000000' || i, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- Nombre de lignes réellement modifiées par une requête
create function pg_temp.touche(q text) returns int language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.je_suis, pg_temp.touche to authenticated, anon;

-- Compte connecté hors équipe, puis membre désactivé
select pg_temp.je_suis(6);
select is((select count(*)::int from orders), 0, 'hors équipe : aucune commande visible');
select is((select count(*)::int from admin_users), 0, 'hors équipe : équipe invisible');
select is(pg_temp.touche($$update editions set status = 'archived'$$), 0, 'hors équipe : édition intouchable');
select throws_ok($$insert into admin_users (email, role) values ('x@test.invalid', 'super_admin')$$, '42501');
select throws_ok($$select admin_stats('e0000000-0000-4000-8000-000000000001')$$, 'ACCES_REFUSE');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('photos', 'x.webp')$$, '42501');
select pg_temp.je_suis(5);
select is((select count(*)::int from orders), 0, 'membre désactivé : aucune commande visible');
select throws_ok($$select admin_revoke_order((select (v->>'order_id')::uuid from o), 'refunded', 'test')$$, 'ACCES_REFUSE');

-- Contenu
select pg_temp.je_suis(3);
select is(pg_temp.touche($$update artists set school = 'Lycée' where slug = 't-art'$$), 1, 'contenu : modifie un candidat');
select is((select count(*)::int from orders), 0, 'contenu : ne voit pas les paiements');
select is(pg_temp.touche($$update vote_packs set price = 1$$), 0, 'contenu : ne change pas les prix');
select is(pg_temp.touche($$update admin_users set role = 'super_admin'$$), 0, 'contenu : ne se donne pas de droits');
select throws_ok($$select admin_revoke_order((select (v->>'order_id')::uuid from o), 'refunded', 'test')$$, 'ACCES_REFUSE');
select throws_ok($$update nominations set is_winner = true where share_slug = 't-nom'$$, 'VOTE_NON_CLOS');
select throws_ok($$update nomination_totals set total_votes = 999$$, '42501');
select throws_ok($$insert into votes (order_item_id, nomination_id, category_id, votes) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 5)$$, '42501');

-- Finance
select pg_temp.je_suis(4);
select is((select count(*)::int from orders where id = (select (v->>'order_id')::uuid from o)), 1, 'finance : voit la commande');
select is(pg_temp.touche($$update artists set school = 'X'$$), 0, 'finance : ne modifie pas les candidats');
select throws_ok($$update orders set status = 'refunded'$$, '42501');
select throws_ok($$select public.credit_reviewed_order((select (v->>'order_id')::uuid from o))$$, '42501');
select throws_ok($$select public.settle_payment('essai', 'tok_adm', 'completed', 5000, gen_random_uuid())$$, '42501');
select throws_ok($$select admin_revoke_order((select (v->>'order_id')::uuid from o), 'refunded', ' ')$$, 'MOTIF_OBLIGATOIRE');
select throws_ok($$select admin_credit_order((select (v->>'order_id')::uuid from o))$$, 'DOSSIER_NON_CREDITABLE');
select is((admin_stats('e0000000-0000-4000-8000-000000000001')->>'recette')::int, 5000, 'finance : recette exacte');
select lives_ok($$select admin_revoke_order((select (v->>'order_id')::uuid from o), 'refunded', 'demande du payeur', true)$$, 'finance : retire les voix');
select is((select total_votes::int from nomination_totals where nomination_id = 'b0000000-0000-4000-8000-000000000001'), 0, 'les voix sont retirées du total');
select is((select count(*)::int from blocked_phones where phone = '+22370000009'), 1, 'numéro bloqué');
select lives_ok($$select admin_unblock_phone('+22370000009')$$, 'finance : débloque un numéro');

-- Administrateur
select pg_temp.je_suis(2);
select is(pg_temp.touche($$update editions set show_results = false where slug = 't-ed'$$), 1, 'admin : modifie l''édition');
select is(pg_temp.touche($$update admin_users set role = 'super_admin'$$), 0, 'admin : ne change pas l''équipe');
select throws_ok($$update legal_documents set content_md = 'x'$$, '42501');
select ok((select count(*) from audit_logs where actor_id = (select id from admin_users where email = 'role2@test.invalid')) >= 1, 'admin : modification au journal');
select throws_ok($$delete from audit_logs$$, '42501');

-- Super administrateur
select pg_temp.je_suis(1);
select is(pg_temp.touche($$update admin_users set role = 'finance' where email = 'role3@test.invalid'$$), 1, 'super admin : change un rôle');
select is(pg_temp.touche($$update admin_users set is_active = false where email = 'role1@test.invalid'$$), 0, 'super admin : ne se retire pas lui-même');

-- Visiteur
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select throws_ok($$select * from orders$$, '42501');
select throws_ok($$select * from admin_users$$, '42501');
select throws_ok($$select admin_stats('e0000000-0000-4000-8000-000000000001')$$, '42501');
select is((select total_votes from nominee_cards where share_slug = 't-nom'), null, 'visiteur : résultats masqués');

reset role;
select * from finish();
rollback;
