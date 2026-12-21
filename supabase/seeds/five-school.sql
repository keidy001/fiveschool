-- =====================================================================
-- FIVE SCHOOL 2026 : catalogue de la maquette (élèves fictifs)
-- Aucune voix au départ. Rejouable sans doublon.
-- =====================================================================
insert into editions (slug, name, number, tagline, ceremony_at, voting_opens_at, voting_closes_at, results_mode, status)
values ('five-school-2026', 'FIVE SCHOOL', 2026, 'Le concours des talents scolaires',
        now() + interval '20 days', now() - interval '1 day', now() + interval '18 days', 'count', 'voting_open')
on conflict (slug) do nothing;

insert into categories (edition_id, slug, name, sort_order, is_duo)
select e.id, c.slug, c.name, c.pos, c.slug = 'miss-play-boy'   -- duo fille et garçon
  from editions e, (values
    ('danseur', 'Meilleur Danseur', 1), ('rappeur', 'Meilleur Rappeur', 2), ('poesie', 'Poésie & Slam', 3),
    ('chant', 'Meilleur Chanteur', 4), ('humour', 'Humour & Théâtre', 5), ('miss-mister', 'Miss & Mister École', 6),
    ('art', 'Dessin & Arts', 7), ('miss-play-boy', 'Miss Play Boy', 8)) as c(slug, name, pos)
 where e.slug = 'five-school-2026'
on conflict (edition_id, slug) do nothing;

with eleves(code, slug, name, category, school, grade, specialty, image) as (values
  ('101', 'moussa-diarra',     'Moussa Diarra',             'danseur',     'Lycée Askia Mohamed',         'Tle TSE',   'Afro-Dance',            'artist-1'),
  ('102', 'aminata-coulibaly', 'Aminata Coulibaly',         'poesie',      'Lycée Notre-Dame du Niger',   '11e LL',    'Slam Demain',           'artist-2'),
  ('103', 'ibrahima-traore',   'Ibrahima Traoré',           'rappeur',     'Lycée Badala',                'Tle TSS',   'Freestyle Bamako',      'artist-3'),
  ('104', 'oumar-sangare',     'Oumar Sangaré',             'danseur',     'Lycée Ba Aminata Diallo',     '10e CG',    'Break & Popping',       'artist-4'),
  ('105', 'fatoumata-keita',   'Fatoumata Keïta',           'chant',       'Lycée Prosper Kamara',        'Tle TLL',   'Voix Soul',             'artist-2'),
  ('106', 'bakary-sidibe',     'Bakary Sidibé',             'rappeur',     'Lycée Technique de Bamako',   '11e STI',   'Rap Conscient',         'artist-3'),
  ('107', 'mariam-konate',     'Mariam Konaté',             'poesie',      'Lycée Massa Makan Diabaté',   'Tle TLL',   'Poésie Classique',      'artist-2'),
  ('108', 'sekou-cisse',       'Sékou Cissé',               'humour',      'Collège Horizon Bamako',      '11e SES',   'Stand-Up Scolaire',     'artist-4'),
  ('109', 'kadiatou-toure',    'Kadiatou Touré',            'miss-mister', 'Lycée Kankou Moussa',         'Tle TSECO', 'Élégance & Culture',    'artist-2'),
  ('110', 'modibo-diakite',    'Modibo Diakité',            'art',         'Lycée Mamadou Sarr',          '10e CG',    'Portraitiste',          'artist-1'),
  ('111', 'boubacar-maiga',    'Boubacar Maïga',            'humour',      'Lycée Soundiata Keïta',       '11e S',     'Imitation & Sketch',    'artist-3'),
  ('112', 'awa-dembele',       'Awa Dembélé',               'chant',       'Lycée Fily Dabo Sissoko',     'Tle TLL',   'Acoustique & Guitare',  'artist-2')
), a as (
  insert into artists (slug, stage_name, nickname, country, school, grade, specialty, photo_url)
  select 'fs26-' || slug, name, case code when '103' then 'MC BKO' when '106' then 'Lil BKO' end, 'Mali', school, grade, specialty, 'assets/' || image || '-960.webp' from eleves
  on conflict (slug) do nothing
  returning id, slug
)
insert into nominations (category_id, artist_id, code, share_slug, sort_order)
select c.id, a.id, s.code, 'fs26-' || s.slug, s.code::int
  from eleves s
  join a on a.slug = 'fs26-' || s.slug
  join editions e on e.slug = 'five-school-2026'
  join categories c on c.edition_id = e.id and c.slug = s.category;

insert into vote_packs (edition_id, name, votes, price, is_custom, unit_price, min_votes, max_votes, is_default, sort_order)
select e.id, p.name, p.votes, p.price, p.custom, p.unit, p.lo, p.hi, p.def, p.pos
  from editions e, (values
    ('5 voix', 5, 1000, false, null::int, null::int, null::int, false, 1),
    ('25 voix', 25, 5000, false, null, null, null, true, 2),
    ('50 voix', 50, 10000, false, null, null, null, false, 3),
    ('250 voix', 250, 50000, false, null, null, null, false, 4),
    ('Autre nombre', null, null, true, 200, 1, 5000, false, 5)) as p(name, votes, price, custom, unit, lo, hi, def, pos)
 where e.slug = 'five-school-2026'
   and not exists (select 1 from vote_packs v where v.edition_id = e.id);
