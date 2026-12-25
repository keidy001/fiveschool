# FIVE SCHOOL 2026

Site de vote payant pour les talents scolaires du Mali, avec classement en direct et espace d'administration.

| Partie | Technologie | Dossier |
|---|---|---|
| Site public et administration | Next.js, React, TypeScript, sur un VPS avec Docker | `web/` |
| Base, comptes, direct, photos | Supabase (PostgreSQL) | `supabase/migrations/` |
| Paiement et règles serveur | Fonctions Supabase (Deno) | `supabase/functions/` |
| Maquette d'origine | HTML, CSS, JavaScript | `maquette/` |

- [Mettre en ligne](docs/mise-en-ligne.md) : VPS, Supabase auto-hébergé, déploiement par GitHub Actions
- [Paiement, direct et sécurité](docs/backend.md)
- [Modèle de données](docs/modele-donnees.md)

## Lancer en local

Il faut Node 22 ou plus et Docker.

```powershell
npm install
npm --prefix web install
npx supabase start
```

Copier `web/.env.example` en `web/.env.local` et `supabase/functions/.env.example` en `supabase/functions/.env`, puis :

- `web/.env.local` : adresse `http://127.0.0.1:54321`, clé publique donnée par `npx supabase status`, site `http://localhost:3000`
- `functions/.env` : `PAYMENT_PROVIDER=demo-local`, `SITE_URL` et `ALLOWED_ORIGINS` à `http://localhost:3000`

Dans deux terminaux :

```powershell
npm run fonctions
```

```powershell
npm run site
```

Le site est sur http://localhost:3000 et l'administration sur http://localhost:3000/admin.
Créer le premier administrateur (le lien affiché lui fait choisir son mot de passe) :

```powershell
npm run admin:creer -- adresse@exemple.org "Prénom Nom"
```

Les e-mails locaux arrivent dans http://127.0.0.1:54324.

## Vérifier

| Commande | Ce qu'elle contrôle |
|---|---|
| `npm run test:db` | Règles de vote et de paiement, droits de chaque rôle |
| `npm run test:orange` | Paiement Orange Money complet avec un faux serveur Orange, voir `docs/backend.md` |
| `npm run test:parcours` | Paiement complet avec un faux prestataire, voir `docs/backend.md` |
| `npm run site:verifier` | Types et compilation du site |
| `npm run votes:simuler` | Fait bouger le classement local (`-- annuler` pour revenir en arrière) |
