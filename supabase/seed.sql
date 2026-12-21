-- =====================================================================
-- Données de démo locales (rechargées à chaque `npx supabase db reset`)
-- Offres reprises de PRIMUD 11 ; artistes, acheteurs et commandes fictifs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Édition
-- ---------------------------------------------------------------------
insert into editions (id, slug, name, number, tagline, ceremony_at, venue,
  dress_code_title, dress_code_text, voting_opens_at, voting_closes_at,
  ticketing_opens_at, ticketing_closes_at, status)
values ('10000000-0000-0000-0000-000000000001', 'primud-11', 'PRIMUD', 11, 'Votes et billetterie',
  '2026-11-29 20:00+00', 'Abidjan',
  'Tenue de soirée exigée',
  'Africain chic, paillettes, éclats d''or : le style vous appartient. Ce soir, brillez autant que les lauréats.',
  '2026-10-15 00:00+00', '2026-11-29 18:00+00',
  '2026-10-15 00:00+00', '2026-11-29 19:00+00',
  'voting_open');

-- ---------------------------------------------------------------------
-- Catégories
-- ---------------------------------------------------------------------
insert into categories (id, edition_id, slug, name, sort_order) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'meilleur-artiste-variete-urban', 'Meilleur artiste variété urban', 1),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'revelation-de-l-annee',          'Révélation de l''année',          2),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'meilleur-clip',                  'Meilleur clip',                   3);

-- ---------------------------------------------------------------------
-- Artistes (fictifs) et nominations
-- ---------------------------------------------------------------------
insert into artists (id, slug, stage_name, country, photo_url) values
  ('30000000-0000-0000-0000-000000000001', 'nova-k',        'NOVA K',        'Côte d''Ivoire', 'https://picsum.photos/seed/nova-k/600/800'),
  ('30000000-0000-0000-0000-000000000002', 'lady-sankofa',  'LADY SANKOFA',  'Côte d''Ivoire', 'https://picsum.photos/seed/lady-sankofa/600/800'),
  ('30000000-0000-0000-0000-000000000003', 'dj-baobab',     'DJ BAOBAB',     'Côte d''Ivoire', 'https://picsum.photos/seed/dj-baobab/600/800'),
  ('30000000-0000-0000-0000-000000000004', 'team-lagune',   'TEAM LAGUNE',   'Côte d''Ivoire', 'https://picsum.photos/seed/team-lagune/600/800'),
  ('30000000-0000-0000-0000-000000000005', 'zara-ivoire',   'ZARA IVOIRE',   'Côte d''Ivoire', 'https://picsum.photos/seed/zara-ivoire/600/800'),
  ('30000000-0000-0000-0000-000000000006', 'kofi-flow',     'KOFI FLOW',     'Ghana',          'https://picsum.photos/seed/kofi-flow/600/800'),
  ('30000000-0000-0000-0000-000000000007', 'mama-kente',    'MAMA KENTE',    'Burkina Faso',   'https://picsum.photos/seed/mama-kente/600/800'),
  ('30000000-0000-0000-0000-000000000008', 'el-savane',     'EL SAVANE',     'Mali',           'https://picsum.photos/seed/el-savane/600/800');

insert into nominations (id, category_id, artist_id, share_slug, sort_order) values
  -- Variété urban
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'urban-nova-k',       1),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'urban-lady-sankofa', 2),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'urban-dj-baobab',    3),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', 'urban-team-lagune',  4),
  -- Révélation
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000005', 'revelation-zara-ivoire', 1),
  ('40000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000006', 'revelation-kofi-flow',   2),
  ('40000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000007', 'revelation-mama-kente',  3),
  -- Meilleur clip (un artiste peut être nominé dans plusieurs catégories)
  ('40000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 'clip-nova-k',   1),
  ('40000000-0000-0000-0000-000000000009', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000008', 'clip-el-savane', 2);

insert into nomination_assets (nomination_id, kind, url, sort_order) values
  ('40000000-0000-0000-0000-000000000001', 'post',  'https://picsum.photos/seed/nova-k-post/1080/1080', 1),
  ('40000000-0000-0000-0000-000000000001', 'story', 'https://picsum.photos/seed/nova-k-story/1080/1920', 2);

-- ---------------------------------------------------------------------
-- Packs de votes (repris du site observé)
-- ---------------------------------------------------------------------
insert into vote_packs (edition_id, name, votes, price, is_custom, unit_price, has_gift, is_default, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Pack Supporteur',    1,    200,    false, null, false, false, 1),
  ('10000000-0000-0000-0000-000000000001', 'Pack Coup de Cœur',  10,   2000,   false, null, false, true,  2),
  ('10000000-0000-0000-0000-000000000001', 'Pack Fan Club',      50,   10000,  false, null, false, false, 3),
  ('10000000-0000-0000-0000-000000000001', 'Pack Forceur',       100,  20000,  false, null, false, false, 4),
  ('10000000-0000-0000-0000-000000000001', 'Pack Amour Propre',  500,  100000, false, null, false, false, 5),
  ('10000000-0000-0000-0000-000000000001', 'Pack Amour Forcé',   1000, 200000, false, null, true,  false, 6),
  ('10000000-0000-0000-0000-000000000001', 'Personnalisé',       null, null,   true,  200,  true,  false, 7);

-- ---------------------------------------------------------------------
-- Billetterie (reprise du site observé)
-- ---------------------------------------------------------------------
insert into ticket_types (id, edition_id, name, tagline, highlight, badge, perks, is_table, stock, sort_order) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Ticket VIP',    'Placement VIP privilégié',         'Cocktail et mignardises offerts', 'Admission',       '{}', false, 300,  1),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Pass Soirée',   'Accès à la cérémonie',             'Tenue de soirée exigée',          'Le plus demandé', '{}', false, 1000, 2),
  ('50000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Pass Prestige', 'Le cercle des invités d''honneur', 'Dîner offert',                    'Admission',       '{}', false, 100,  3),
  ('50000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Le Carré',      'Option 1 million',                 null,                              '✦ Le Carré ✦',
     array['Accès Tapis Rouge','Laissez-passer / Invitations','4 Champagnes (Moët ou Laurent Perrier)','2 Whiskys (Jack Daniel''s ou Hennessy)'], true, 200, 4),
  ('50000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', 'Carré d''Or',   'Option 2 millions',                null,                              '✦ Carré d''Or ✦',
     array['Table VIP 10 personnes','Dîner VIP','6 Champagnes','2 Whiskys','1 Vodka'], true, 100, 5);

insert into ticket_offers (ticket_type_id, label, seats, price, compare_at_price, discount_label, max_per_order, sort_order) values
  ('50000000-0000-0000-0000-000000000001', '1 personne', 1,  50000,   null,   null,    10, 1),
  ('50000000-0000-0000-0000-000000000001', 'À deux',     2,  75000,   100000, '−25 %', 5,  2),
  ('50000000-0000-0000-0000-000000000002', '1 personne', 1,  20000,   null,   null,    10, 1),
  ('50000000-0000-0000-0000-000000000002', 'À deux',     2,  30000,   40000,  '−25 %', 5,  2),
  ('50000000-0000-0000-0000-000000000003', '1 personne', 1,  100000,  null,   null,    10, 1),
  ('50000000-0000-0000-0000-000000000003', 'À deux',     2,  150000,  200000, '−25 %', 5,  2),
  ('50000000-0000-0000-0000-000000000004', 'La table · 10 invités', 10, 1000000, null, null, 2, 1),
  ('50000000-0000-0000-0000-000000000005', 'La table · 10 invités', 10, 2000000, null, null, 2, 1);

-- ---------------------------------------------------------------------
-- Grades, sponsors, documents légaux, admin
-- ---------------------------------------------------------------------
insert into grades (edition_id, name, min_votes, sort_order) values
  (null, 'Supporteur',  1,    1),
  (null, 'Fan',         50,   2),
  (null, 'Ambassadeur', 500,  3),
  (null, 'Légende',     2000, 4);

insert into sponsors (edition_id, name, tier, sort_order) values
  ('10000000-0000-0000-0000-000000000001', 'Sponsor Démo Or',     'or',     1),
  ('10000000-0000-0000-0000-000000000001', 'Sponsor Démo Argent', 'argent', 2);

insert into legal_documents (kind, version, content_md, published_at) values
  ('cgv',     1, E'# Conditions générales de vente (démo)\n\nPaiement contesté ou annulé : toutes les voix de la commande sont retirées et le numéro peut être bloqué.', now()),
  ('privacy', 1, E'# Politique de confidentialité (démo)', now());

insert into admin_users (email, full_name, role) values
  ('admin@example.com',   'Admin Démo',      'super_admin'),
  ('scanner@example.com', 'Contrôle entrée', 'scanner');

-- ---------------------------------------------------------------------
-- Votants, commandes payées et voix (fictifs). Code à 4 chiffres : 1234
-- ---------------------------------------------------------------------
insert into customers (id, email, phone, display_name, pin_hash) values
  ('60000000-0000-0000-0000-000000000001', 'awa@example.com',   '+2250700000001', 'Awa',   extensions.crypt('1234', extensions.gen_salt('bf'))),
  ('60000000-0000-0000-0000-000000000002', 'yao@example.com',   '+2250700000002', 'Yao',   extensions.crypt('1234', extensions.gen_salt('bf'))),
  ('60000000-0000-0000-0000-000000000003', 'fatou@example.com', '+2250700000003', 'Fatou', extensions.crypt('1234', extensions.gen_salt('bf')));

-- Une commande payée + un paiement + une ligne de voix par entrée du tableau.
do $$
declare
  r       record;
  v_order uuid;
  v_item  uuid;
  v_cat   uuid;
  v_meth  payment_method;
  i       int := 0;
begin
  for r in
    select * from (values
      ('60000000-0000-0000-0000-000000000001'::uuid, '40000000-0000-0000-0000-000000000001'::uuid, 1000, 'wave'),
      ('60000000-0000-0000-0000-000000000002'::uuid, '40000000-0000-0000-0000-000000000001'::uuid, 100,  'orange'),
      ('60000000-0000-0000-0000-000000000002'::uuid, '40000000-0000-0000-0000-000000000002'::uuid, 500,  'mtn'),
      ('60000000-0000-0000-0000-000000000003'::uuid, '40000000-0000-0000-0000-000000000003'::uuid, 500,  'visa'),
      ('60000000-0000-0000-0000-000000000003'::uuid, '40000000-0000-0000-0000-000000000004'::uuid, 50,   'wave'),
      ('60000000-0000-0000-0000-000000000001'::uuid, '40000000-0000-0000-0000-000000000005'::uuid, 100,  'orange'),
      ('60000000-0000-0000-0000-000000000002'::uuid, '40000000-0000-0000-0000-000000000006'::uuid, 50,   'wave'),
      ('60000000-0000-0000-0000-000000000003'::uuid, '40000000-0000-0000-0000-000000000007'::uuid, 10,   'mtn'),
      ('60000000-0000-0000-0000-000000000001'::uuid, '40000000-0000-0000-0000-000000000008'::uuid, 100,  'wave'),
      ('60000000-0000-0000-0000-000000000003'::uuid, '40000000-0000-0000-0000-000000000009'::uuid, 50,   'orange')
    ) as t(customer_id, nomination_id, votes, operator)
  loop
    i := i + 1;
    v_meth := case when r.operator = 'visa' then 'card' else 'mobile_money' end;
    select category_id into v_cat from nominations where id = r.nomination_id;

    insert into orders (reference, edition_id, kind, customer_id, email, phone, total_amount,
                        payment_method, status, terms_accepted_at, paid_at)
    select 'DEMO-V' || lpad(i::text, 3, '0'), '10000000-0000-0000-0000-000000000001', 'vote',
           c.id, c.email, c.phone, r.votes * 200, v_meth, 'paid', now(), now()
      from customers c where c.id = r.customer_id
    returning id into v_order;

    insert into order_vote_items (order_id, nomination_id, votes, amount)
    values (v_order, r.nomination_id, r.votes, r.votes * 200)
    returning id into v_item;

    insert into payments (order_id, provider, provider_ref, method, operator, amount, status)
    values (v_order, 'demo', 'DEMO-PAY-V' || i, v_meth, r.operator, r.votes * 200, 'succeeded');

    insert into votes (order_item_id, nomination_id, category_id, customer_id, votes)
    values (v_item, r.nomination_id, v_cat, r.customer_id, r.votes);
  end loop;

  update customers c
     set total_votes = s.v, total_spent = s.a
    from (select o.customer_id, sum(it.votes) v, sum(it.amount) a
            from orders o join order_vote_items it on it.order_id = o.id
           where o.status = 'paid' group by o.customer_id) s
   where s.customer_id = c.id;
end $$;

-- ---------------------------------------------------------------------
-- Une commande de billets payée : 1 duo Pass Soirée → 2 billets QR
-- ---------------------------------------------------------------------
with o as (
  insert into orders (reference, edition_id, kind, customer_id, email, phone, total_amount,
                      payment_method, status, terms_accepted_at, paid_at)
  values ('DEMO-T001', '10000000-0000-0000-0000-000000000001', 'ticket',
          '60000000-0000-0000-0000-000000000001', 'awa@example.com', '+2250700000001',
          30000, 'mobile_money', 'paid', now(), now())
  returning id
), it as (
  insert into order_ticket_items (order_id, ticket_offer_id, quantity, unit_price, amount, holder_name)
  select o.id, tof.id, 1, tof.price, tof.price, 'Awa Démo'
    from o, ticket_offers tof
   where tof.ticket_type_id = '50000000-0000-0000-0000-000000000002' and tof.seats = 2
  returning id, order_id
), pay as (
  insert into payments (order_id, provider, provider_ref, method, operator, amount, status)
  select order_id, 'demo', 'DEMO-PAY-T1', 'mobile_money', 'wave', 30000, 'succeeded' from it
)
insert into tickets (order_item_id, ticket_type_id, edition_id, customer_id, code, holder_name, seat_index)
select it.id, '50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
       '60000000-0000-0000-0000-000000000001', 'DEMO-QR-' || s, 'Awa Démo', s
  from it, generate_series(1, 2) s;
