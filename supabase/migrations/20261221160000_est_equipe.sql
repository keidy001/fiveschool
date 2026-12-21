-- Le site demande à la base si le compte connecté fait partie de l'équipe,
-- avant de refaire ses pages publiques.
create function public.est_equipe() returns boolean
language sql stable security invoker set search_path = '' as $$
  select private.has_role('super_admin', 'admin', 'content', 'finance');
$$;
revoke execute on function public.est_equipe from public, anon;
grant execute on function public.est_equipe to authenticated;
