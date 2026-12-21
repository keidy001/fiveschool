-- =====================================================================
-- Socle d'une vraie mise en ligne : édition en brouillon, catégories, tarifs
-- et modèles de textes. Aucun élève fictif. Rejouable sans doublon.
-- L'édition reste invisible du public tant qu'elle est en brouillon.
-- =====================================================================
insert into editions (slug, name, number, tagline, ceremony_at, voting_opens_at, voting_closes_at, results_mode, status)
values ('five-school-2026', 'FIVE SCHOOL', 2026, 'Le concours des talents scolaires',
        now() + interval '90 days', now() + interval '30 days', now() + interval '80 days', 'count', 'draft')
on conflict (slug) do nothing;

insert into categories (edition_id, slug, name, sort_order, is_duo)
select e.id, c.slug, c.name, c.pos, c.slug = 'miss-play-boy'   -- duo fille et garçon
  from editions e, (values
    ('danseur', 'Meilleur Danseur', 1), ('rappeur', 'Meilleur Rappeur', 2), ('poesie', 'Poésie & Slam', 3),
    ('chant', 'Meilleur Chanteur', 4), ('humour', 'Humour & Théâtre', 5), ('miss-mister', 'Miss & Mister École', 6),
    ('art', 'Dessin & Arts', 7), ('miss-play-boy', 'Miss Play Boy', 8)) as c(slug, name, pos)
 where e.slug = 'five-school-2026'
on conflict (edition_id, slug) do nothing;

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

-- Modèles à faire relire. Les crochets signalent ce qui manque.
insert into legal_documents (kind, version, content_md, published_at)
select k, coalesce((select max(version) from legal_documents d where d.kind = k), 0) + 1, txt, now()
  from (values
  ('cgv', $md$## Organisateur
FIVE SCHOOL est organisé par [raison sociale, numéro d'immatriculation, adresse].

## Objet
Ces conditions encadrent l'achat de voix pour soutenir un élève candidat. Une voix n'est ni un don, ni un jeu d'argent, et ne donne droit à aucun gain.

## Prix et paiement
Le prix est affiché en francs CFA avant le paiement. Les voix sont ajoutées dès que le prestataire de paiement confirme l'encaissement.

## Clôture
Un paiement confirmé plus de 30 minutes après la clôture des votes n'est pas compté automatiquement. L'organisateur examine alors la demande.

## Remboursement et contestation
Les voix comptées ne sont pas remboursables, sauf erreur de l'organisateur. Si un paiement est contesté ou annulé, les voix correspondantes sont retirées et le numéro peut être bloqué.

## Fraude
L'organisateur peut retirer des voix obtenues par un moyen de paiement volé ou par un procédé automatisé.

## Contact
[E-mail et téléphone du service client].$md$),
  ('privacy', $md$## Données collectées
Pour chaque achat, nous conservons le numéro de téléphone débité, le montant, le candidat choisi, la date, l'adresse IP et un identifiant d'appareil. Nous ne voyons jamais votre code secret Orange Money.

## Utilisation
Ces données servent à compter les voix, à répondre aux réclamations et à détecter la fraude. Elles ne sont ni vendues ni utilisées pour de la publicité.

## Conservation
[Durée de conservation à fixer].

## Élèves candidats
Le nom, la photo, l'établissement et la classe sont publiés avec l'autorisation de l'élève et, pour un mineur, de son représentant légal.

## Vos droits
Vous pouvez demander l'accès, la correction ou la suppression de vos données à [adresse e-mail].$md$)) as t(k, txt)
 where not exists (select 1 from legal_documents d where d.kind = t.k and d.content_md = t.txt);
