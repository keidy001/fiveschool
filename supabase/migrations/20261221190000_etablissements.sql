-- =====================================================================
-- Établissements : une liste gérée par l'équipe, choisie dans la fiche candidat.
-- artists.school garde le nom : la vue publique et le site ne changent pas.
--   renommer un établissement met à jour ses candidats
--   un établissement qui a des candidats ne se supprime pas
-- =====================================================================
create table public.schools (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (name = btrim(name) and char_length(name) between 2 and 120),
  city       text check (char_length(btrim(city)) between 1 and 80),
  created_at timestamptz not null default now()
);
-- « lycée badala » et « Lycée Badala » sont le même établissement
create unique index schools_name_ci on public.schools (lower(name));

alter table public.schools enable row level security;
revoke all on public.schools from anon, authenticated;
grant select, insert, update, delete on public.schools to authenticated;
create policy "equipe lit" on public.schools for select to authenticated
  using ((select private.has_role('super_admin','admin','content','finance')));
create policy "contenu ajoute" on public.schools for insert to authenticated
  with check ((select private.has_role('super_admin','admin','content')));
create policy "contenu modifie" on public.schools for update to authenticated
  using ((select private.has_role('super_admin','admin','content')))
  with check ((select private.has_role('super_admin','admin','content')));
create policy "contenu supprime" on public.schools for delete to authenticated
  using ((select private.has_role('super_admin','admin','content')));

create trigger audit_change after insert or update or delete on public.schools
for each row execute function private.audit_change();

-- Reprise des noms déjà saisis dans les fiches
update public.artists set school = nullif(btrim(school), '') where school is distinct from nullif(btrim(school), '');
insert into public.schools (name)
select distinct on (lower(school)) school from public.artists where school is not null order by lower(school), school;
update public.artists a set school = s.name from public.schools s where lower(s.name) = lower(a.school) and s.name <> a.school;

-- Un nom inconnu écrit dans une fiche rejoint la liste
create or replace function private.register_school() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  new.school := nullif(btrim(new.school), '');
  if new.school is not null then
    insert into public.schools (name) values (new.school) on conflict do nothing;
    select name into new.school from public.schools where lower(name) = lower(new.school);
  end if;
  return new;
end $$;
revoke execute on function private.register_school from public, anon, authenticated;
create trigger school_register before insert or update of school on public.artists
for each row execute function private.register_school();

alter table public.artists add constraint artists_school_fkey
  foreign key (school) references public.schools (name) on update cascade on delete restrict;
create index artists_school_idx on public.artists (school);
