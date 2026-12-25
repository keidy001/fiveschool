#!/bin/sh
# Lancé par GitHub Actions, en deux temps :
#   mettre-a-jour.sh base         configuration au premier passage, sauvegarde,
#                                 migrations, fonctions, services Supabase et Caddy
#   mettre-a-jour.sh site <tag>   démarre l'image du site déjà chargée
set -eu
APP=${APP:-/opt/fiveschool/app}
SB=${SB:-/opt/fiveschool/supabase}
export APP SB
cd "$SB"

# Démarre des services et attend qu'ils soient prêts. Au premier démarrage,
# certains (Storage, Realtime) préparent leurs tables et dépassent le délai
# de leur contrôle : on leur laisse jusqu'à trois essais.
demarrer() {
  for essai in 1 2 3; do
    docker compose up -d --wait --remove-orphans "$@" && return 0
    echo "Services pas encore prêts (essai $essai), nouvel essai dans 20 s"
    sleep 20
  done
  docker compose ps
  return 1
}

case "${1:-}" in
base)
  if [ ! -f .fiveschool-configure ]; then
    echo "== Première configuration"
    sh "$APP/deploy/vps/configurer.sh"
  fi

  echo "== Services Supabase"
  # Realtime et Storage créent leurs propres tables au démarrage :
  # ils doivent tourner avant les migrations.
  # shellcheck disable=SC2046
  demarrer $(docker compose config --services | grep -vx web)

  echo "== Base"
  [ ! -f .fiveschool-amorce ] || sh "$APP/deploy/vps/sauvegarder.sh"
  sh "$APP/deploy/vps/migrer.sh"

  if [ ! -f .fiveschool-amorce ]; then
    echo "== Données de départ et relecture automatique des paiements"
    secret=$(grep '^RECONCILE_SECRET=' .env | cut -d= -f2-)
    docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -X -q \
      < "$APP/supabase/seeds/mise-en-service.sql"
    docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -X -q \
      -v url="http://api-gw:8000/functions/v1/reconcile-payments" -v secret="$secret" <<'SQL'
select vault.create_secret(:'url', 'reconcile_url')
 where not exists (select 1 from vault.secrets where name = 'reconcile_url');
select vault.create_secret(:'secret', 'reconcile_secret')
 where not exists (select 1 from vault.secrets where name = 'reconcile_secret');
SQL
    touch .fiveschool-amorce
  fi

  echo "== Fonctions"
  # Le routeur officiel (main) reste ; nos fonctions remplacent les autres.
  for d in "$APP"/supabase/functions/*/; do
    name=$(basename "$d")
    [ "$name" = main ] && continue
    rm -rf "volumes/functions/$name"
    cp -r "$d" "volumes/functions/$name"
  done

  docker compose restart functions
  # Clé publique (visible dans le navigateur), utilisée pour construire le site.
  echo "PUBLISHABLE_KEY=$(grep '^SUPABASE_PUBLISHABLE_KEY=' .env | cut -d= -f2-)"
  ;;

site)
  TAG=${2:?étiquette de l image du site}
  sed -i "s/^WEB_TAG=.*/WEB_TAG=$TAG/" .env
  demarrer web
  echo "== Nettoyage : on garde les 3 dernières images du site"
  docker image ls fiveschool-web --format '{{.Tag}}' | grep -vx "$TAG" | tail -n +3 |
    while read -r t; do docker image rm "fiveschool-web:$t" >/dev/null 2>&1 || true; done
  echo "Site à jour ($TAG)."
  ;;

*)
  echo "Usage : mettre-a-jour.sh base | site <tag>"; exit 2 ;;
esac
