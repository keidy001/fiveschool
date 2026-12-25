# Mise en ligne

## Avant de commencer : ce que l'organisation doit fournir

- [ ] Le compte marchand Orange Money et les identifiants de l'API (voir [backend.md](backend.md)). Sans lui, le site s'ouvre mais on ne peut pas voter.
- [ ] Les vrais candidats et leurs photos. Beaucoup sont mineurs : une autorisation écrite des parents pour l'image et la participation.
- [ ] Les textes légaux, à faire relire : les passages entre crochets restent à compléter.
- [ ] L'e-mail, le téléphone et l'adresse de contact.
- [ ] Les partenaires qui ont donné leur accord.
- [ ] Le nom de domaine, et un service d'envoi d'e-mails (SMTP) pour les invitations de l'équipe.
- [ ] Un VPS Ubuntu 24.04 ou Debian 12 : 4 Go de mémoire au minimum (8 Go conseillés pendant les votes), 2 processeurs, 60 Go de disque SSD.
- [ ] Un espace de stockage hors du VPS pour recopier les sauvegardes (autre serveur, stockage objet).

## 1. Ce qui tourne sur le VPS

Tout est sur une seule machine, dans Docker :

| Service | Rôle |
|---|---|
| Supabase auto-hébergé (version officielle figée `self-hosted/v0.8.7`) | base Postgres, comptes de l'équipe, direct, photos, fonctions de paiement |
| Site (`web/Dockerfile`) | le site public et l'administration |
| Caddy | HTTPS automatique (Let's Encrypt) pour les deux adresses |

Deux adresses pointent vers le VPS (enregistrements DNS de type A) :

- `SITE_DOMAIN`, par exemple `fiveschool.ml` : le site ;
- `API_DOMAIN`, par exemple `api.fiveschool.ml` : l'API Supabase. Seules les routes dont le site a besoin y passent.

Seuls les ports 22, 80 et 443 sont ouverts. La base n'est jamais exposée sur Internet. Studio, l'interface d'administration de Supabase, n'est pas publié : on l'ouvre par un tunnel SSH (voir plus bas).

Sur le VPS :

```
/opt/fiveschool/
  supabase/       Supabase officiel + son .env (tous les secrets du serveur)
  app/            fichiers envoyés par GitHub Actions (migrations, fonctions, scripts)
  sauvegardes/    sauvegarde chaque nuit à 3 h et avant chaque mise à jour, gardées 14 jours
```

## 2. Préparer le VPS (une fois)

1. Faire pointer `SITE_DOMAIN` et `API_DOMAIN` vers l'adresse IP du VPS.
2. Sur votre ordinateur, créer une clé SSH réservée à GitHub Actions :
   ```powershell
   ssh-keygen -t ed25519 -N '""' -C github-actions -f fiveschool-deploy
   ```
   Cela crée `fiveschool-deploy` (clé privée, pour GitHub) et `fiveschool-deploy.pub` (clé publique, pour le VPS).
3. Copier le script sur le VPS, puis le lancer en root avec le contenu de `fiveschool-deploy.pub` :
   ```powershell
   scp deploy/vps/preparer-serveur.sh root@IP-DU-VPS:/root/
   ```
   ```bash
   sudo sh /root/preparer-serveur.sh "ssh-ed25519 AAAA... github-actions"
   ```
   Le script installe Docker et Supabase, crée l'utilisateur `deploy` (le seul que GitHub utilise), ferme le pare-feu et programme les sauvegardes. À la fin, il affiche la ligne à mettre dans le secret `VPS_KNOWN_HOSTS`.
4. Dans GitHub : **Settings > Environments > New environment**, nommé `production`.

   **Secrets** :

   | Nom | Valeur |
   |---|---|
   | `VPS_HOST` | l'adresse IP du VPS |
   | `VPS_SSH_KEY` | le contenu du fichier `fiveschool-deploy` (clé privée). Effacer ensuite ce fichier de l'ordinateur. |
   | `VPS_KNOWN_HOSTS` | la ligne affichée par le script : GitHub refusera de se connecter à une autre machine |

   **Variables** :

   | Nom | Exemple |
   |---|---|
   | `SITE_DOMAIN` | `fiveschool.ml` |
   | `API_DOMAIN` | `api.fiveschool.ml` |
   | `ACME_EMAIL` | l'adresse qui reçoit les alertes de certificat HTTPS |

   Conseillé : cocher **Required reviewers**, pour qu'une personne valide chaque mise en ligne.
5. Lancer le workflow **Déployer** (onglet Actions > Déployer > Run workflow). Au premier passage, il configure Supabase pour vos adresses, crée la base et les données de départ (édition en brouillon, sans élève fictif), puis démarre le site.
6. Sur le VPS, compléter `/opt/fiveschool/supabase/.env` (en tant que `deploy`) :
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME` : sans eux, les invitations de l'équipe ne partent pas ;
   - `ORANGE_CLIENT_ID`, `ORANGE_CLIENT_SECRET`, `ORANGE_MERCHANT_KEY`, puis `ORANGE_MODE=live` et `ORANGE_CURRENCY` une fois les essais validés avec Orange.

   Puis appliquer :
   ```bash
   cd /opt/fiveschool/supabase && docker compose up -d
   ```

## 3. Mises en ligne suivantes

Chaque envoi sur la branche `main` lance les deux workflows :

| Workflow | Quand | Ce qu'il fait |
|---|---|---|
| `Vérifier` ([verifier.yml](../.github/workflows/verifier.yml)) | chaque pull request et chaque branche | tests de la base sur une base jetable, contrôle des types, construction du site |
| `Déployer` ([deployer.yml](../.github/workflows/deployer.yml)) | envoi sur `main`, ou lancement manuel | les mêmes vérifications, puis sur le VPS : sauvegarde, migrations, fonctions, services. Ensuite il construit l'image du site, la charge sur le VPS, la démarre et contrôle les pages en ligne. |

Si une vérification échoue, rien n'est mis en ligne. Deux mises en ligne ne tournent jamais en même temps. Une migration qui supprime une colonne s'applique telle quelle : la relire avant de l'envoyer sur `main`.

GitHub ne détient que la clé SSH. Les secrets du serveur (clés Supabase, Orange, SMTP) restent dans le `.env` du VPS.

## 4. Entretien du VPS

- **Sauvegardes** : `/opt/fiveschool/sauvegardes` (base complète et photos). Les recopier régulièrement hors du VPS : une copie sur la même machine ne protège pas d'une panne du disque. Une restauration se fait sur une installation neuve : l'essayer une fois avant l'ouverture des votes, pour savoir la faire le jour où il le faut.
- **Studio** (tables, journaux, utilisateurs), depuis votre ordinateur :
  ```powershell
  ssh -L 8000:127.0.0.1:8000 deploy@IP-DU-VPS
  ```
  puis ouvrir http://localhost:8000 (identifiant `DASHBOARD_USERNAME` et mot de passe `DASHBOARD_PASSWORD` du `.env`).
- **Journaux** : `docker compose logs -f functions` (paiements) ou `docker compose logs -f web` (site), dans `/opt/fiveschool/supabase`.
- **Mises à jour de Supabase** : ne pas les faire pendant les votes. Changer la version dans `preparer-serveur.sh`, la tester ailleurs, puis suivre le guide officiel de mise à jour.
- Le système se met à jour seul pour les correctifs de sécurité (`unattended-upgrades`).

## 5. Premier administrateur

Sur votre ordinateur, dans un terminal où `SUPABASE_URL` (`https://API_DOMAIN`), `SUPABASE_SECRET_KEY` (la valeur `SUPABASE_SECRET_KEY` du `.env` du VPS) et `SITE_URL` sont définis, le temps de cette commande :

```powershell
npm run admin:creer -- adresse@exemple.org "Prénom Nom"
```

Le lien affiché ouvre le compte. Ne l'envoyer qu'à la personne concernée. Les autres membres s'invitent depuis la page **Équipe**.

| Rôle | Accès |
|---|---|
| Super administrateur | Tout, dont l'équipe |
| Administrateur | Tout, sauf changer l'équipe |
| Contenu | Candidats, photos, disciplines, partenaires |
| Finance | Paiements, dossiers à vérifier, recette |

## 6. Remplir, puis ouvrir

1. **Réglages** : dates, contact, prix, textes légaux. L'édition est en brouillon : le site affiche « arrive bientôt ».
2. **Candidats** : ajouter les fiches et les photos.
3. Passer l'état à « Publié » : le site est visible, le vote est fermé.
4. Faire un paiement de test complet avec le prestataire, puis un vrai paiement de 200 FCFA. Vérifier le reçu, le total et la page **Paiements**.
5. Passer l'état à « Votes ouverts ».

## Pendant le concours

- **À vérifier**, dans Paiements : de l'argent reçu dont les voix attendent une décision. À regarder chaque jour.
- **Retirer les voix** ne rend pas l'argent : le remboursement se fait chez le prestataire.
- Le vote se ferme seul à la date de clôture. Passer ensuite l'état à « Votes clos » pour désigner les lauréats.
- Comparer la recette du tableau de bord avec le relevé du prestataire (export Excel).
