#!/bin/sh
# Applique les migrations de supabase/migrations qui ne le sont pas encore.
# Même registre que la CLI Supabase (supabase_migrations.schema_migrations).
# Chaque fichier passe dans une transaction : en cas d'erreur, rien n'est gardé.
set -eu
APP=${APP:-/opt/fiveschool/app}
cd "${SB:-/opt/fiveschool/supabase}"

psql() { docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -X -q "$@"; }

psql -c "set client_min_messages = warning;
         create schema if not exists supabase_migrations;
         create table if not exists supabase_migrations.schema_migrations
           (version text primary key, statements text[], name text);"

faites=$(psql -At -c "select version from supabase_migrations.schema_migrations")
n=0
for f in "$APP"/supabase/migrations/*.sql; do
  base=$(basename "$f" .sql)
  version=${base%%_*}
  name=${base#*_}
  if printf '%s\n' "$faites" | grep -qx "$version"; then continue; fi
  echo "Migration $base"
  { cat "$f"; printf "\ninsert into supabase_migrations.schema_migrations (version, name) values ('%s', '%s');\n" "$version" "$name"; } \
    | psql --single-transaction -f -
  n=$((n + 1))
done
echo "$n migration(s) appliquée(s)."
