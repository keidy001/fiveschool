#!/bin/sh
# À lancer UNE fois, en root, sur un VPS Ubuntu ou Debian neuf :
#   sudo sh preparer-serveur.sh "ssh-ed25519 AAAA... github-actions"
# L'argument est la clé SSH PUBLIQUE que GitHub Actions utilisera.
#
# Ce script :
#   1. installe Docker et Supabase auto-hébergé (script officiel, version figée) ;
#   2. crée l'utilisateur « deploy », le seul que GitHub Actions utilise ;
#   3. ferme le pare-feu sauf SSH, HTTP et HTTPS ;
#   4. programme une sauvegarde chaque nuit.
set -eu

SUPABASE_REF=self-hosted/v0.8.7
RACINE=/opt/fiveschool
CLE=${1:?Donnez la clé SSH publique de GitHub Actions entre guillemets}

[ "$(id -u)" = 0 ] || { echo "À lancer en root (sudo)."; exit 1; }

echo "== Paquets et pare-feu"
apt-get update -q
apt-get install -y -q curl git openssl jq ca-certificates ufw unattended-upgrades
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "== Supabase auto-hébergé ($SUPABASE_REF)"
mkdir -p "$RACINE/app" "$RACINE/sauvegardes"
cd "$RACINE"
if [ ! -f supabase/.env ]; then
  curl -fsSL "https://raw.githubusercontent.com/supabase/supabase/$SUPABASE_REF/docker/setup.sh" -o /tmp/supabase-setup.sh
  sh /tmp/supabase-setup.sh -y --ref "$SUPABASE_REF" --project-dir supabase
  rm -f /tmp/supabase-setup.sh
fi
chmod 600 supabase/.env

echo "== Utilisateur deploy"
id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys
grep -qxF "$CLE" /home/deploy/.ssh/authorized_keys || printf '%s\n' "$CLE" >> /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
chown -R deploy:deploy "$RACINE/app" "$RACINE/sauvegardes"
chown deploy:deploy "$RACINE/supabase" "$RACINE/supabase/.env"
chown -R deploy:deploy "$RACINE/supabase/volumes/functions"

echo "== Sauvegarde chaque nuit à 3 h"
echo "0 3 * * * deploy sh $RACINE/app/deploy/vps/sauvegarder.sh >> $RACINE/sauvegardes/journal.log 2>&1" > /etc/cron.d/fiveschool
chmod 644 /etc/cron.d/fiveschool

echo ""
echo "Serveur prêt. À recopier dans le secret GitHub VPS_KNOWN_HOSTS"
echo "(remplacer l'adresse en début de ligne si VPS_HOST en utilise une autre) :"
echo ""
ssh-keyscan -t ed25519 localhost 2>/dev/null | sed "s/^localhost/$(hostname -I | cut -d' ' -f1)/"
echo ""
echo "Ensuite : lancer le workflow « Déployer » depuis GitHub."
