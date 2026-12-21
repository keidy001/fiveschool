# Mise en ligne

## Avant de commencer : ce que l'organisation doit fournir

- [ ] Le compte marchand Orange Money et les identifiants de l'API (voir [backend.md](backend.md)). Sans lui, le site s'ouvre mais on ne peut pas voter.
- [ ] Les vrais candidats et leurs photos. Beaucoup sont mineurs : une autorisation écrite des parents pour l'image et la participation.
- [ ] Les textes légaux, à faire relire : les passages entre crochets restent à compléter.
- [ ] L'e-mail, le téléphone et l'adresse de contact.
- [ ] Les partenaires qui ont donné leur accord.
- [ ] Le nom de domaine, et un service d'envoi d'e-mails (SMTP) pour les invitations de l'équipe.

## 1. Supabase

1. Créer un projet dédié. Choisir l'offre payante avant l'ouverture des votes : l'offre gratuite met le projet en pause, n'a pas de sauvegarde quotidienne et limite le nombre de visiteurs en direct.
2. Envoyer la structure :
   ```powershell
   npx supabase link
   ```
   ```powershell
   npx supabase db push
   ```
3. Dans l'éditeur SQL, exécuter une fois `supabase/seeds/mise-en-service.sql`. **Ne jamais exécuter `five-school.sql`** : il contient des élèves fictifs.
4. **Authentication**
   - Sign In / Providers : désactiver « Allow new users to sign up ». Mot de passe : 12 caractères au moins.
   - URL Configuration : Site URL = l'adresse du site ; Redirect URLs = `https://votre-site/admin/mot-de-passe`.
   - Emails : recopier `supabase/templates/invite.html` et `recovery.html`, puis renseigner le SMTP.
5. **Realtime > Settings** : désactiver « Allow public access ».
6. Copier `supabase/functions/.env.example` en `supabase/functions/.env.production`, le remplir (`SITE_URL`, `ALLOWED_ORIGINS`, `RECONCILE_SECRET`, `PAYMENT_METHODS=orange_money`, `PAYMENT_PROVIDER=orange-money` et les variables `ORANGE_*` une fois reçues), puis :
   ```powershell
   npx supabase secrets set --env-file supabase/functions/.env.production
   ```
   ```powershell
   npx supabase functions deploy
   ```
7. Activer la relecture automatique des paiements, dans l'éditeur SQL :
   ```sql
   select vault.create_secret('https://VOTRE-PROJET.supabase.co/functions/v1/reconcile-payments', 'reconcile_url');
   select vault.create_secret('LA MEME VALEUR QUE RECONCILE_SECRET', 'reconcile_secret');
   ```

## 2. Vercel

1. Créer un projet dont le **Root Directory** est `web`.
2. Variables d'environnement, avant la première compilation (elle lit la base) :

   | Nom | Valeur |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://VOTRE-PROJET.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_KEY` | la clé **publishable**, jamais la clé secrète |
   | `NEXT_PUBLIC_EDITION` | `five-school-2026` |
   | `NEXT_PUBLIC_SITE_URL` | l'adresse finale du site |

3. L'offre gratuite de Vercel est réservée à un usage personnel : un site qui encaisse de l'argent demande l'offre Pro.

## 3. Premier administrateur

Dans un terminal où `SUPABASE_URL`, `SUPABASE_SECRET_KEY` et `SITE_URL` sont définis, le temps de cette commande :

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

## 4. Remplir, puis ouvrir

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
