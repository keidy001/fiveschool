-- =====================================================================
-- Plateforme "Votes et billetterie" (type PRIMUD) — schéma PostgreSQL
-- Montants en entiers, unité = FCFA (XOF n'a pas de décimales).
-- =====================================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists citext with schema public;  -- e-mails insensibles à la casse

-- ---------------------------------------------------------------------
-- Types énumérés
-- ---------------------------------------------------------------------
create type edition_status   as enum ('draft', 'published', 'voting_open', 'voting_closed', 'archived');
create type order_kind       as enum ('vote', 'ticket');
create type order_status     as enum ('pending', 'paid', 'failed', 'cancelled', 'expired', 'refunded', 'disputed');
create type payment_method   as enum ('mobile_money', 'card');
create type payment_status   as enum ('initiated', 'pending', 'succeeded', 'failed', 'cancelled', 'refunded', 'charged_back');
create type vote_status      as enum ('valid', 'revoked');
create type ticket_status    as enum ('valid', 'checked_in', 'cancelled');
create type admin_role       as enum ('super_admin', 'admin', 'finance', 'content', 'scanner');

-- =====================================================================
-- 1. CATALOGUE : éditions, catégories, artistes, nominations
-- =====================================================================

-- Une édition = un événement (ex. "PRIMUD 11", cérémonie le 29/11).
create table editions (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null,                 -- 'primud-11'
  name             text not null,                        -- 'PRIMUD'
  number           int,                                  -- 11
  tagline          text,                                 -- 'Votes et billetterie'
  ceremony_at      timestamptz not null,                 -- sert au compte à rebours
  venue            text,
  dress_code_title text,                                 -- 'Tenue de soirée exigée'
  dress_code_text  text,
  logo_url         text,
  voting_opens_at  timestamptz,
  voting_closes_at timestamptz,
  ticketing_opens_at  timestamptz,
  ticketing_closes_at timestamptz,
  show_results     boolean not null default true,        -- afficher les % publiquement
  results_mode     text not null default 'percent' check (results_mode in ('percent','count','hidden')),
  status           edition_status not null default 'draft',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table categories (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references editions(id) on delete cascade,
  slug        text not null,                             -- 'meilleur-artiste-variete-urban'
  name        text not null,
  description text,
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  -- surcharge éventuelle des dates de l'édition
  voting_opens_at  timestamptz,
  voting_closes_at timestamptz,
  unique (edition_id, slug)
);

-- L'artiste existe indépendamment des éditions (réutilisable d'une année à l'autre).
create table artists (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  stage_name  text not null,                             -- 'LIL JAY'
  bio         text,
  country     text,
  photo_url   text,
  label_name  text,                                      -- logo/maison affiché sur la carte
  label_logo_url text,
  socials     jsonb not null default '{}'::jsonb,        -- {instagram:…, tiktok:…}
  created_at  timestamptz not null default now()
);

-- Nomination = un artiste dans une catégorie d'une édition. C'est la cible du vote.
create table nominations (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references categories(id) on delete cascade,
  artist_id    uuid not null references artists(id) on delete restrict,
  card_image_url text,                                   -- visuel de la carte nominé
  share_slug   text unique not null,                     -- lien de vote partageable
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  is_winner    boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (category_id, artist_id)
);

-- Affiches à partager ("Partagez les affiches de LIL JAY" : posts, stories, vidéos).
create table nomination_assets (
  id            uuid primary key default gen_random_uuid(),
  nomination_id uuid not null references nominations(id) on delete cascade,
  kind          text not null check (kind in ('post','story','video')),
  url           text not null,
  sort_order    int not null default 0
);

-- =====================================================================
-- 2. OFFRES : packs de votes, billets
-- =====================================================================

-- Packs : Supporteur 1 vote/200, Coup de cœur 10/2 000, … Personnalisé = prix unitaire.
create table vote_packs (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references editions(id) on delete cascade,
  name         text not null,                            -- 'Pack Coup de Cœur'
  votes        int check (votes > 0),                    -- null si personnalisé
  price        int check (price >= 0),                   -- null si personnalisé
  is_custom    boolean not null default false,
  unit_price   int check (unit_price > 0),               -- 200 FCFA / vote pour le personnalisé
  min_votes    int,
  max_votes    int,
  has_gift     boolean not null default false,           -- icône cadeau
  is_default   boolean not null default false,
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  check ( (is_custom and unit_price is not null) or (not is_custom and votes is not null and price is not null) )
);

-- Type de billet : Ticket VIP, Pass Soirée, Pass Prestige, Le Carré, Carré d'Or.
create table ticket_types (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references editions(id) on delete cascade,
  name        text not null,                             -- 'Pass Soirée'
  tagline     text,                                      -- 'Accès à la cérémonie'
  highlight   text,                                      -- 'TENUE DE SOIRÉE EXIGÉE'
  badge       text,                                      -- 'LE PLUS DEMANDÉ', '✦ LE CARRÉ ✦'
  perks       text[] not null default '{}',              -- ['4 Champagnes', '2 Whiskys', …]
  is_table    boolean not null default false,            -- table de 10
  stock       int,                                       -- places totales (null = illimité)
  sort_order  int not null default 0,
  is_active   boolean not null default true
);

-- Formule vendable d'un type : "1 personne" 20 000, "À deux" 30 000 (barré 40 000), "Table 10" 1 000 000.
create table ticket_offers (
  id               uuid primary key default gen_random_uuid(),
  ticket_type_id   uuid not null references ticket_types(id) on delete cascade,
  label            text not null,                        -- 'À deux'
  seats            int not null check (seats > 0),       -- nb de billets QR émis par unité
  price            int not null check (price >= 0),
  compare_at_price int,                                  -- prix barré
  discount_label   text,                                 -- '−25 %'
  max_per_order    int not null default 10,
  sort_order       int not null default 0,
  is_active        boolean not null default true
);

-- =====================================================================
-- 3. VOTANTS / ACHETEURS
-- =====================================================================

-- Compte créé au premier achat avec l'e-mail ; connexion e-mail + code à 4 chiffres.
create table customers (
  id            uuid primary key default gen_random_uuid(),
  email         citext unique,
  phone         text,                                    -- format E.164 (+225…)
  display_name  text,
  pin_hash      text,                                    -- hash du code à 4 chiffres (jamais en clair)
  pin_failed_attempts int not null default 0,
  pin_locked_until    timestamptz,
  total_votes   int not null default 0,                  -- dénormalisé pour les grades
  total_spent   int not null default 0,
  is_blocked    boolean not null default false,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- "Sur cet appareil" : achats retrouvés sans compte via un identifiant d'appareil anonyme.
create table devices (
  id          uuid primary key,                          -- généré côté client, stocké en localStorage
  customer_id uuid references customers(id) on delete set null,
  user_agent  text,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

-- Codes de réinitialisation ("Code oublié ?") envoyés par e-mail.
create table pin_reset_tokens (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  token_hash  text not null,
  expires_at  timestamptz not null,
  used_at     timestamptz
);

-- Grades du votant (ex. Supporter, Fan, Légende) selon le total de votes.
create table grades (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid references editions(id) on delete cascade, -- null = global
  name        text not null,
  min_votes   int not null,
  badge_url   text,
  sort_order  int not null default 0
);

-- Numéros bloqués (paiement contesté / fraude).
create table blocked_phones (
  phone       text primary key,
  reason      text,
  order_id    uuid,
  blocked_at  timestamptz not null default now(),
  blocked_by  uuid
);

-- =====================================================================
-- 4. COMMANDES & PAIEMENTS
-- =====================================================================

create table orders (
  id             uuid primary key default gen_random_uuid(),
  reference      text unique not null,                   -- ex. 'PR11-7K3QZ'
  edition_id     uuid not null references editions(id),
  kind           order_kind not null,
  customer_id    uuid references customers(id),
  device_id      uuid references devices(id),
  email          citext,
  phone          text,                                   -- numéro saisi (Mobile Money)
  total_amount   int not null check (total_amount >= 0),
  currency       char(3) not null default 'XOF',
  payment_method payment_method not null,
  status         order_status not null default 'pending',
  terms_accepted_at timestamptz not null,                -- case CGV cochée
  ip_address     inet,
  user_agent     text,
  paid_at        timestamptz,
  expires_at     timestamptz,                            -- commande non payée expirée
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on orders (customer_id);
create index on orders (device_id);
create index on orders (phone);
create index on orders (status, created_at);

-- Ligne de commande vote : une nomination + un pack (ou nombre libre).
create table order_vote_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders(id) on delete cascade,
  nomination_id uuid not null references nominations(id),
  vote_pack_id  uuid references vote_packs(id),
  votes         int not null check (votes > 0),
  amount        int not null check (amount >= 0)          -- prix figé au moment de l'achat
);

-- Ligne de commande billet.
create table order_ticket_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders(id) on delete cascade,
  ticket_offer_id uuid not null references ticket_offers(id),
  quantity        int not null check (quantity > 0),      -- "Nombre de duos"
  unit_price      int not null,
  amount          int not null,
  holder_name     text                                     -- "Nom sur le billet"
);

-- Une tentative de paiement chez l'agrégateur (CinetPay, PayDunya, FedaPay, Stripe…).
create table payments (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders(id) on delete cascade,
  provider        text not null,                           -- 'cinetpay'
  provider_ref    text,                                    -- id transaction chez le PSP
  method          payment_method not null,
  operator        text,                                    -- 'wave','orange','mtn','moov','visa','mastercard'
  payer_phone     text,
  amount          int not null,
  fees            int,
  status          payment_status not null default 'initiated',
  checkout_url    text,
  failure_reason  text,
  raw_response    jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (provider, provider_ref)
);

-- Journal brut des webhooks (idempotence + audit).
create table payment_events (
  id           bigserial primary key,
  provider     text not null,
  event_id     text,
  payment_id   uuid references payments(id),
  event_type   text,
  payload      jsonb not null,
  signature_ok boolean,
  processed_at timestamptz,
  received_at  timestamptz not null default now(),
  unique (provider, event_id)
);

-- =====================================================================
-- 5. VOTES (registre) & BILLETS émis
-- =====================================================================

-- Registre des voix créditées. Une ligne par article payé ; révocable si paiement contesté.
create table votes (
  id             uuid primary key default gen_random_uuid(),
  order_item_id  uuid not null unique references order_vote_items(id) on delete cascade,
  nomination_id  uuid not null references nominations(id),
  category_id    uuid not null references categories(id),  -- dénormalisé pour les agrégats
  customer_id    uuid references customers(id),
  votes          int not null check (votes > 0),
  status         vote_status not null default 'valid',
  credited_at    timestamptz not null default now(),
  revoked_at     timestamptz,
  revoke_reason  text
);
create index on votes (nomination_id) where status = 'valid';
create index on votes (category_id)   where status = 'valid';

-- Compteurs maintenus par trigger (lecture rapide des % en direct).
create table nomination_totals (
  nomination_id uuid primary key references nominations(id) on delete cascade,
  category_id   uuid not null references categories(id) on delete cascade,
  total_votes   bigint not null default 0,
  updated_at    timestamptz not null default now()
);

-- Un billet = une personne = un QR code ("2 billets QR seront émis, un par personne").
create table tickets (
  id              uuid primary key default gen_random_uuid(),
  order_item_id   uuid not null references order_ticket_items(id) on delete cascade,
  ticket_type_id  uuid not null references ticket_types(id),
  edition_id      uuid not null references editions(id),
  customer_id     uuid references customers(id),
  code            text unique not null,                    -- jeton signé encodé dans le QR
  holder_name     text,
  seat_index      int not null default 1,                  -- 1..seats (duo, table de 10)
  table_label     text,                                    -- pour les carrés
  status          ticket_status not null default 'valid',
  checked_in_at   timestamptz,
  checked_in_by   uuid,
  created_at      timestamptz not null default now()
);

-- =====================================================================
-- 6. ADMINISTRATION
-- =====================================================================

create table admin_users (
  id          uuid primary key default gen_random_uuid(),
  email       citext unique not null,
  full_name   text,
  role        admin_role not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table sponsors (
  id          uuid primary key default gen_random_uuid(),
  edition_id  uuid not null references editions(id) on delete cascade,
  name        text not null,
  logo_url    text,
  website_url text,
  tier        text,
  sort_order  int not null default 0
);

-- Pages légales (CGV, politique de confidentialité) versionnées.
create table legal_documents (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('cgv','privacy')),
  version     int not null,
  content_md  text not null,
  published_at timestamptz,
  unique (kind, version)
);

create table audit_logs (
  id          bigserial primary key,
  actor_type  text not null check (actor_type in ('admin','system','webhook')),
  actor_id    uuid,
  action      text not null,                               -- 'vote.revoke', 'ticket.checkin', …
  entity_type text not null,
  entity_id   uuid,
  data        jsonb,
  created_at  timestamptz not null default now()
);

-- =====================================================================
-- 7. Triggers & vues
-- =====================================================================

-- Maintient nomination_totals quand un vote est crédité ou révoqué.
create or replace function trg_votes_totals() returns trigger language plpgsql
set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'valid' then
    insert into nomination_totals (nomination_id, category_id, total_votes)
    values (new.nomination_id, new.category_id, new.votes)
    on conflict (nomination_id) do update
      set total_votes = nomination_totals.total_votes + excluded.total_votes, updated_at = now();
  elsif tg_op = 'UPDATE' and old.status = 'valid' and new.status = 'revoked' then
    update nomination_totals
       set total_votes = total_votes - old.votes, updated_at = now()
     where nomination_id = old.nomination_id;
  end if;
  return new;
end $$;

create trigger votes_totals after insert or update of status on votes
for each row execute function trg_votes_totals();

-- Classement public par catégorie avec pourcentage (ce qu'affiche la page catégorie).
create view category_results with (security_invoker = true) as
select
  n.category_id,
  n.id            as nomination_id,
  a.stage_name,
  coalesce(t.total_votes, 0) as total_votes,
  round(100.0 * coalesce(t.total_votes, 0)
        / nullif(sum(coalesce(t.total_votes, 0)) over (partition by n.category_id), 0), 1) as percent,
  rank() over (partition by n.category_id order by coalesce(t.total_votes, 0) desc) as rank
from nominations n
join artists a on a.id = n.artist_id
left join nomination_totals t on t.nomination_id = n.id
where n.is_active;

-- =====================================================================
-- 8. Sécurité Supabase (RLS)
-- Principe : le public (anon) lit le catalogue et les résultats.
-- Commandes, paiements, votes, billets et comptes ne sont écrits que
-- par le serveur (Edge Functions avec la clé service_role, qui ignore RLS).
-- =====================================================================

do $$
declare t text;
begin
  foreach t in array array[
    'editions','categories','artists','nominations','nomination_assets',
    'vote_packs','ticket_types','ticket_offers','customers','devices',
    'pin_reset_tokens','grades','blocked_phones','orders','order_vote_items',
    'order_ticket_items','payments','payment_events','votes','nomination_totals',
    'tickets','admin_users','sponsors','legal_documents','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Lecture publique du catalogue (uniquement les éléments publiés / actifs).
create policy "public read editions"   on editions   for select to anon, authenticated using (status <> 'draft');
create policy "public read categories" on categories for select to anon, authenticated using (is_active);
create policy "public read artists"    on artists    for select to anon, authenticated using (true);
create policy "public read nominations" on nominations for select to anon, authenticated using (is_active);
create policy "public read assets"     on nomination_assets for select to anon, authenticated using (true);
create policy "public read vote_packs" on vote_packs for select to anon, authenticated using (is_active);
create policy "public read ticket_types"  on ticket_types  for select to anon, authenticated using (is_active);
create policy "public read ticket_offers" on ticket_offers for select to anon, authenticated using (is_active);
create policy "public read grades"     on grades     for select to anon, authenticated using (true);
create policy "public read sponsors"   on sponsors   for select to anon, authenticated using (true);
create policy "public read legal"      on legal_documents for select to anon, authenticated using (published_at is not null);

-- Résultats : visibles seulement si l'édition les affiche.
create policy "public read totals" on nomination_totals for select to anon, authenticated
using (exists (
  select 1 from categories c join editions e on e.id = c.edition_id
  where c.id = nomination_totals.category_id and e.show_results and e.results_mode <> 'hidden'
));
