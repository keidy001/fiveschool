-- npx supabase test db   (tout est annulé à la fin)
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Données de test, indépendantes des seeds
insert into editions (id, slug, name, number, ceremony_at, voting_opens_at, voting_closes_at, status)
values ('e0000000-0000-4000-8000-000000000001', 't-ed', 'Test', 9999, now() + interval '9 days', now() - interval '1 day', now() + interval '1 day', 'voting_open');
insert into categories (id, edition_id, slug, name) values ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 't-cat', 'Cat');
insert into artists (id, slug, stage_name) values ('a0000000-0000-4000-8000-000000000001', 't-art', 'Élève');
insert into nominations (id, category_id, artist_id, share_slug) values ('b0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 't-nom');
insert into vote_packs (edition_id, name, votes, price) values ('e0000000-0000-4000-8000-000000000001', '25', 25, 5000);
insert into vote_packs (edition_id, name, is_custom, unit_price, min_votes, max_votes) values ('e0000000-0000-4000-8000-000000000001', 'x', true, 200, 1, 5000);

create temp table r (k text primary key, v jsonb);
create function pg_temp.cmd(k text, votes int, phone text default '+22370000001', dev uuid default gen_random_uuid(), idem uuid default gen_random_uuid()) returns jsonb language plpgsql as $$
declare o jsonb;
begin
  o := public.create_vote_order(dev, idem, 'b0000000-0000-4000-8000-000000000001', votes, 'mobile_money', 'orange_money', phone, null, true, 'paydunya');
  if o->>'checkout_url' is null and not (o->>'existing')::boolean then
    perform public.attach_checkout((o->>'payment_id')::uuid, 'tok_' || k, 'https://exemple.test/' || k);
  end if;
  insert into r values (k, o) on conflict do nothing;
  return o;
end $$;
create function pg_temp.regler(k text, statut text, montant int, tok text default null) returns jsonb language sql as
$$ select public.settle_payment('paydunya', coalesce(tok, 'tok_' || $1), statut, montant, (select (v->>'order_id')::uuid from r where r.k = $1)) $$;
create function pg_temp.total() returns int language sql as
$$ select coalesce((select total_votes from public.nomination_totals where nomination_id = 'b0000000-0000-4000-8000-000000000001'), 0) $$;

-- Prix calculé par le serveur
select is((pg_temp.cmd('a', 25)->>'amount')::int, 5000, 'pack de 25 voix : 5 000 FCFA');
select is((pg_temp.cmd('b', 7)->>'amount')::int, 1400, 'nombre libre : 7 x 200 FCFA');
select throws_ok($$select pg_temp.cmd('x', 0)$$, 'NOMBRE_DE_VOIX_INVALIDE');
select throws_ok($$select pg_temp.cmd('x', -5)$$, 'NOMBRE_DE_VOIX_INVALIDE');
select throws_ok($$select pg_temp.cmd('x', 5001)$$, 'NOMBRE_DE_VOIX_INVALIDE');
select is(pg_temp.total(), 0, 'une commande non payée ne donne aucune voix');

-- Règlement
select throws_ok($$select pg_temp.regler('a', 'completed', 5000, 'tok_invente')$$, 'PAIEMENT_INCONNU');
select throws_ok($$select public.settle_payment('paydunya', 'tok_a', 'completed', 5000, gen_random_uuid())$$, 'COMMANDE_INCOHERENTE');
select is(pg_temp.regler('a', 'pending', 5000)->>'changed', 'false', 'en attente : rien ne change');
select is(pg_temp.regler('a', 'completed', 5000)->>'status', 'paid', 'paiement confirmé');
select is(pg_temp.total(), 25, '25 voix créditées');
select is(pg_temp.regler('a', 'completed', 5000)->>'changed', 'false', 'notification répétée ignorée');
select is(pg_temp.regler('a', 'failed', 5000)->>'status', 'paid', 'un échec tardif n''annule pas un paiement');
select is(pg_temp.total(), 25, 'toujours 25 voix');
select is(pg_temp.regler('b', 'completed', 200)->>'review', 'montant_incoherent', 'montant réduit détecté');
select is(pg_temp.total(), 25, 'montant réduit : aucune voix');

-- Échec puis réussite de la même facture
select isnt(pg_temp.cmd('c', 25, '+22370000002'), null, 'commande c');
select is(pg_temp.regler('c', 'failed', 5000)->>'status', 'failed', 'échec enregistré');
select is(pg_temp.regler('c', 'completed', 5000)->>'status', 'paid', 'réussite après échec');
select is(pg_temp.total(), 50, 'voix créditées après échec puis réussite');

-- Double clic
select is(pg_temp.cmd('d1', 25, '+22370000003', '70000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001')->>'order_id',
          pg_temp.cmd('d2', 25, '+22370000003', '70000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001')->>'order_id',
          'même clé : même commande');
select throws_ok($$select pg_temp.cmd('d3', 50, '+22370000003', '70000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001')$$, 'CLE_DEJA_UTILISEE');

-- Contestation
select lives_ok($$select public.revoke_order((select (v->>'order_id')::uuid from r where k = 'a'), 'disputed', 'test', true)$$, 'contestation enregistrée');
select is(pg_temp.total(), 25, 'contestation : les voix sont retirées');
select is(pg_temp.regler('a', 'completed', 5000)->>'changed', 'false', 'une commande contestée ne se recrédite pas');
select throws_ok($$select pg_temp.cmd('x', 25)$$, 'NUMERO_BLOQUE');

-- Registre protégé, même pour le serveur
select throws_like($$delete from votes$$, '%ne se supprime pas%');
select throws_like($$update votes set votes = 999 where status = 'valid'$$, '%que révoquée%');
select throws_like($$insert into votes (order_item_id, nomination_id, category_id, votes)
  select i.id, i.nomination_id, 'c0000000-0000-4000-8000-000000000001', i.votes from order_vote_items i
   where i.order_id = (select (v->>'order_id')::uuid from r where k = 'b')$$, '%non payée%');

-- Limite de fréquence
select throws_ok($$select pg_temp.cmd('f' || n, 1, '+22370000009') from generate_series(1, 9) n$$, 'TROP_DE_DEMANDES');

-- Fermeture du vote
select isnt(pg_temp.cmd('t', 25, '+22370000004'), null, 'commande t');
update editions set voting_closes_at = now() - interval '1 hour' where slug = 't-ed';
select throws_ok($$select pg_temp.cmd('x', 25, '+22370000005')$$, 'VOTE_FERME');
select is(pg_temp.regler('t', 'completed', 5000)->>'review', 'paiement_tardif', 'paiement après la clôture : à vérifier');
select is(pg_temp.total(), 25, 'paiement tardif : pas de voix automatique');
select lives_ok($$select public.credit_reviewed_order((select (v->>'order_id')::uuid from r where k = 't'))$$, 'dossier accepté');
select is(pg_temp.total(), 50, 'voix créditées après décision humaine');

-- Diffusion en direct
select ok((select count(*) from realtime.messages where topic = 'resultats:t-ed' and private) >= 4, 'totaux diffusés sur le canal privé');
select ok(not exists (select 1 from realtime.messages where payload::text like '%2237000%'), 'aucun téléphone diffusé');

-- Ce que peut faire un visiteur
set local role anon;
select throws_ok($$select * from orders$$, '42501');
select throws_ok($$select * from payments$$, '42501');
select throws_ok($$insert into votes (order_item_id, nomination_id, category_id, votes) values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1)$$, '42501');
select throws_ok($$update nomination_totals set total_votes = 1000000$$, '42501');
select throws_ok($$select settle_payment('paydunya', 'tok_b', 'completed', 1400, gen_random_uuid())$$, '42501');
select throws_ok($$select create_vote_order(gen_random_uuid(), gen_random_uuid(), 'b0000000-0000-4000-8000-000000000001', 1, 'mobile_money', 'x', 'x', null, true, 'x')$$, '42501');
select ok((select count(*) from nominee_cards where edition_slug = 't-ed') = 1, 'le catalogue reste lisible');
reset role;

select * from finish();
rollback;
