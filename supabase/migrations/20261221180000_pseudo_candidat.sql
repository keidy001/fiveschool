-- Pseudo du candidat (facultatif), affiché sous son nom et trouvé par la recherche.
alter table public.artists
  add column nickname text check (char_length(btrim(nickname)) between 1 and 40);

-- Pseudos écrits jusqu'ici dans le nom : Ibrahima "MC BKO" Traoré -> Ibrahima Traoré + MC BKO
update public.artists
   set nickname = btrim(substring(stage_name from '"([^"]{1,40})"')),
       stage_name = btrim(regexp_replace(stage_name, '\s*"[^"]{1,40}"\s*', ' '))
 where stage_name ~ '^[^"]*[^"\s][^"]*"[^"]*[^"\s][^"]*"[^"]*$' and char_length(substring(stage_name from '"([^"]*)"')) <= 40;

create or replace view public.nominee_cards with (security_invoker = true) as
select n.id, n.code, n.share_slug, e.slug as edition_slug,
       c.id as category_id, c.slug as category_slug, c.name as category_name,
       a.stage_name as name, a.school, a.grade, a.specialty, a.bio,
       coalesce(n.card_image_url, a.photo_url) as image_url,
       case when e.show_results and e.results_mode <> 'hidden' then coalesce(t.total_votes, 0) end as total_votes,
       c.sort_order as category_order,
       n.is_winner,
       a.nickname
  from public.nominations n
  join public.categories c on c.id = n.category_id and c.is_active
  join public.editions   e on e.id = c.edition_id
  join public.artists    a on a.id = n.artist_id
  left join public.nomination_totals t on t.nomination_id = n.id
 where n.is_active;
