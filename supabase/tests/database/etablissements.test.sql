-- npx supabase test db   (tout est annulé à la fin)
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) select ('91000000-0000-4000-8000-00000000000' || i)::uuid, 'etab' || i || '@test.invalid' from generate_series(1, 3) i;
insert into admin_users (email, role, user_id, is_active) values
  ('etab1@test.invalid', 'content', '91000000-0000-4000-8000-000000000001', true),
  ('etab2@test.invalid', 'finance', '91000000-0000-4000-8000-000000000002', true);
-- etab3 : compte connecté, mais hors de l'équipe
create function pg_temp.je_suis(i int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '91000000-0000-4000-8000-00000000000' || i, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.touche(q text) returns int language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
grant execute on function pg_temp.je_suis, pg_temp.touche to authenticated, anon;

-- Contenu
select pg_temp.je_suis(1);
select lives_ok($$insert into schools (name, city) values ('T-Lycée Alpha', 'Ségou')$$, 'contenu : ajoute un établissement');
select throws_ok($$insert into schools (name) values ('t-lycée alpha')$$, '23505', null, 'même nom en minuscules : refusé');
select lives_ok($$insert into artists (slug, stage_name, school) values ('t-e1', 'Élève 1', ' t-lycée ALPHA ')$$, 'fiche avec un établissement connu');
select is((select school from artists where slug = 't-e1'), 'T-Lycée Alpha', 'le nom de la liste est repris');
select lives_ok($$insert into artists (slug, stage_name, school) values ('t-e2', 'Élève 2', 'T-Lycée Bêta')$$, 'fiche avec un établissement nouveau');
select is((select count(*)::int from schools where name = 'T-Lycée Bêta'), 1, 'il rejoint la liste');
select lives_ok($$insert into artists (slug, stage_name, school) values ('t-e3', 'Élève 3', '  ')$$, 'fiche sans établissement');
select is((select school from artists where slug = 't-e3'), null, 'un nom vide devient absent');
select is(pg_temp.touche($$update schools set name = 'T-Lycée Gamma' where name = 'T-Lycée Alpha'$$), 1, 'contenu : renomme');
select is((select school from artists where slug = 't-e1'), 'T-Lycée Gamma', 'le candidat suit le nouveau nom');
select throws_ok($$delete from schools where name = 'T-Lycée Gamma'$$, '23503', null, 'établissement utilisé : suppression refusée');
select is(pg_temp.touche($$update artists set school = null where slug = 't-e1'$$), 1, 'le candidat quitte l''établissement');
select is(pg_temp.touche($$delete from schools where name = 'T-Lycée Gamma'$$), 1, 'sans candidat : suppression possible');

-- Finance
select pg_temp.je_suis(2);
select is((select count(*)::int from schools where name = 'T-Lycée Bêta'), 1, 'finance : lit la liste');
select is(pg_temp.touche($$update schools set city = 'X'$$), 0, 'finance : ne modifie pas');
select throws_ok($$insert into schools (name) values ('T-Non')$$, '42501');

-- Hors équipe, puis visiteur
select pg_temp.je_suis(3);
select is((select count(*)::int from schools), 0, 'hors équipe : liste invisible');
select throws_ok($$insert into schools (name) values ('T-Non')$$, '42501');
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
select throws_ok($$select * from schools$$, '42501');

reset role;
select ok((select count(*) from audit_logs where action = 'schools.insert' and data ->> 'name' = 'T-Lycée Alpha') = 1, 'ajout inscrit au journal');
select * from finish();
rollback;
