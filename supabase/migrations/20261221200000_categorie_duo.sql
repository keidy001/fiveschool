-- Catégories en duo : une candidature = une fille et un garçon, votés ensemble.
-- La fiche garde un seul nom affiché, « Prénom Nom & Prénom Nom ».
alter table public.categories add column is_duo boolean not null default false;

insert into public.categories (edition_id, slug, name, sort_order, is_duo)
select e.id, 'miss-play-boy', 'Miss Play Boy',
       (select coalesce(max(c.sort_order), 0) + 1 from public.categories c where c.edition_id = e.id), true
  from public.editions e where e.slug = 'five-school-2026'
on conflict (edition_id, slug) do nothing;
