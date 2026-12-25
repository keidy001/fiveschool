#!/bin/sh
# Première configuration de /opt/fiveschool/supabase/.env pour FIVE SCHOOL.
# Lancé une seule fois par mettre-a-jour.sh ; les modifications faites ensuite
# à la main dans .env (Orange, SMTP…) ne sont jamais écrasées.
# Attend SITE_DOMAIN, API_DOMAIN et ACME_EMAIL dans l'environnement.
set -eu
: "${SITE_DOMAIN:?}" "${API_DOMAIN:?}" "${ACME_EMAIL:?}"
APP=${APP:-/opt/fiveschool/app}
cd "${SB:-/opt/fiveschool/supabase}"

grep -q '^# ---- FIVE SCHOOL' .env || { printf '\n'; cat "$APP/deploy/vps/fiveschool.env.example"; } >> .env

regler() { # regler NOM valeur : remplace la ligne NOM=… de .env
  if grep -q "^$1=" .env; then
    sed -i "s|^$1=.*|$1=$2|" .env
  else
    printf '%s=%s\n' "$1" "$2" >> .env
  fi
}

regler COMPOSE_FILE "docker-compose.yml:../app/deploy/vps/compose.fiveschool.yml"
regler SITE_DOMAIN "$SITE_DOMAIN"
regler API_DOMAIN "$API_DOMAIN"
regler ACME_EMAIL "$ACME_EMAIL"
regler SUPABASE_PUBLIC_URL "https://$API_DOMAIN"
regler API_EXTERNAL_URL "https://$API_DOMAIN/auth/v1"
regler SITE_URL "https://$SITE_DOMAIN"
regler ADDITIONAL_REDIRECT_URLS "https://$SITE_DOMAIN/admin/mot-de-passe"
regler DISABLE_SIGNUP true
regler ENABLE_ANONYMOUS_USERS false
regler ENABLE_PHONE_SIGNUP false
regler FUNCTIONS_VERIFY_JWT false
regler ORANGE_NOTIF_URL "https://$API_DOMAIN/functions/v1/payment-webhook"
grep -q '^RECONCILE_SECRET=.\+' .env || regler RECONCILE_SECRET "$(openssl rand -hex 32)"

chmod 600 .env
touch .fiveschool-configure
echo "Configuration écrite dans $(pwd)/.env"
